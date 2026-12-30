package com.ankush.auth.service;

import com.ankush.auth.model.EmailVerification;
import com.ankush.auth.model.User;
import com.ankush.auth.repository.EmailVerificationRepository;
import com.ankush.auth.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;

/**
 * Email OTP for registration.
 *
 * Rules: 6 digits from SecureRandom, stored only as an HMAC hash, valid 5 minutes,
 * 5 attempts per code, 60 seconds between emails, at most 3 emails per 10 minutes per address.
 * The User row is created only after the correct OTP is entered.
 */
@Service
public class OtpService {

    private static final Duration OTP_VALID_FOR = Duration.ofMinutes(5);
    private static final Duration RESEND_COOLDOWN = Duration.ofSeconds(60);
    private static final Duration RATE_WINDOW = Duration.ofMinutes(10);
    private static final Duration KEEP_PENDING_FOR = Duration.ofHours(24);
    private static final int MAX_SENDS_PER_WINDOW = 3;
    private static final int MAX_ATTEMPTS = 5;

    private static final SecureRandom RANDOM = new SecureRandom();

    private final EmailVerificationRepository verifications;
    private final UserRepository users;
    private final EmailService emailService;
    private final PasswordEncoder encoder;
    private final byte[] hmacKey;

    public OtpService(EmailVerificationRepository verifications,
                      UserRepository users,
                      EmailService emailService,
                      PasswordEncoder encoder,
                      @Value("${app.jwt.secret}") String secret) {
        this.verifications = verifications;
        this.users = users;
        this.emailService = emailService;
        this.encoder = encoder;
        // Prefix keeps this key different from the key used to sign JWTs
        this.hmacKey = ("otp-hmac-key:" + secret).getBytes(StandardCharsets.UTF_8);
    }

    // ------------------------------------------------------------------
    // Register: validate, send the OTP, remember the pending registration
    // ------------------------------------------------------------------

    public void startRegistration(String name, String email, String mobile, String rawPassword) {
        Instant now = Instant.now();
        verifications.deleteStale(now.minus(KEEP_PENDING_FOR));

        if (users.existsByEmail(email)) {
            throw conflict("An account with this email already exists.");
        }
        if (users.existsByMobile(mobile)) {
            throw conflict("An account with this mobile number already exists.");
        }

        EmailVerification pending = verifications.findByEmail(email).orElse(null);
        if (pending != null) {
            enforceSendLimits(pending, now);
        } else {
            pending = new EmailVerification(email, now);
        }

        String otp = generateOtp();

        // Send first: if the email cannot be sent, nothing is saved and no limit is used up.
        emailService.sendOtp(email, name, otp);

        pending.setName(name);
        pending.setMobile(mobile);
        pending.setPasswordHash(encoder.encode(rawPassword));
        pending.setVerified(false);
        storeNewOtp(pending, email, otp, now);
    }

    // ------------------------------------------------------------------
    // Resend: new OTP, old one stops working
    // ------------------------------------------------------------------

    public void resend(String email) {
        Instant now = Instant.now();

        EmailVerification pending = verifications.findByEmail(email).orElse(null);
        if (pending == null || pending.isVerified() || pending.getPasswordHash() == null) {
            return; // nothing pending: the caller still answers with the same generic message
        }

        enforceSendLimits(pending, now);

        String otp = generateOtp();
        emailService.sendOtp(email, pending.getName(), otp);
        storeNewOtp(pending, email, otp, now);
    }

    // ------------------------------------------------------------------
    // Verify: check the OTP, then create the real user
    // ------------------------------------------------------------------

    public User verifyAndCreateUser(String email, String otp) {
        Instant now = Instant.now();

        EmailVerification pending = verifications.findByEmail(email).orElseThrow(OtpService::invalidOtp);

        if (pending.isVerified() || pending.getPasswordHash() == null) {
            throw invalidOtp();
        }
        if (pending.getOtpHash() == null) {
            throw tooManyAttempts(); // invalidated after too many wrong codes
        }
        if (now.isAfter(pending.getExpiresAt())) {
            throw invalidOtp();
        }

        // Count this attempt first (atomic in the database), then compare the code.
        if (verifications.incrementAttempts(pending.getId(), MAX_ATTEMPTS) == 0) {
            verifications.invalidateOtp(pending.getId());
            throw tooManyAttempts();
        }

        if (!matches(email, otp, pending.getOtpHash())) {
            if (pending.getAttempts() + 1 >= MAX_ATTEMPTS) {
                verifications.invalidateOtp(pending.getId());
            }
            throw invalidOtp();
        }

        // Correct code. Someone may have taken the email or mobile since the OTP was sent.
        if (users.existsByEmail(email)) {
            throw conflict("An account with this email already exists.");
        }
        if (users.existsByMobile(pending.getMobile())) {
            throw conflict("An account with this mobile number already exists.");
        }

        User user = users.save(new User(pending.getName(), email, pending.getMobile(), pending.getPasswordHash()));

        pending.setVerified(true);
        pending.setOtpHash(null);
        pending.setPasswordHash(null);
        verifications.save(pending);

        return user;
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    /** "ankush@gmail.com" becomes "a***@gmail.com". */
    public static String maskEmail(String email) {
        int at = email.indexOf('@');
        if (at < 1) {
            return "***";
        }
        return email.charAt(0) + "***" + email.substring(at);
    }

    private void enforceSendLimits(EmailVerification pending, Instant now) {
        long sinceLast = Duration.between(pending.getLastSentAt(), now).getSeconds();
        if (sinceLast < RESEND_COOLDOWN.getSeconds()) {
            long wait = RESEND_COOLDOWN.getSeconds() - sinceLast;
            throw tooManyRequests("Please wait " + wait + " seconds before requesting a new OTP.");
        }

        Duration inWindow = Duration.between(pending.getSendWindowStart(), now);
        if (inWindow.compareTo(RATE_WINDOW) < 0 && pending.getSendCount() >= MAX_SENDS_PER_WINDOW) {
            long waitSeconds = RATE_WINDOW.getSeconds() - inWindow.getSeconds();
            long waitMinutes = Math.max(1, (waitSeconds + 59) / 60);
            throw tooManyRequests("Too many OTP requests. Please try again in " + waitMinutes + " minute(s).");
        }
    }

    private void storeNewOtp(EmailVerification pending, String email, String otp, Instant now) {
        pending.setOtpHash(hash(email, otp));
        pending.setExpiresAt(now.plus(OTP_VALID_FOR));
        pending.setAttempts(0);

        if (Duration.between(pending.getSendWindowStart(), now).compareTo(RATE_WINDOW) >= 0) {
            pending.setSendWindowStart(now);
            pending.setSendCount(1);
        } else {
            pending.setSendCount(pending.getSendCount() + 1);
        }
        pending.setLastSentAt(now);

        verifications.save(pending);
    }

    private static String generateOtp() {
        return String.format("%06d", RANDOM.nextInt(1_000_000));
    }

    private String hash(String email, String otp) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(hmacKey, "HmacSHA256"));
            byte[] digest = mac.doFinal((email + ":" + otp).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC-SHA256 is not available", e);
        }
    }

    private boolean matches(String email, String otp, String storedHash) {
        return MessageDigest.isEqual(
                hash(email, otp).getBytes(StandardCharsets.UTF_8),
                storedHash.getBytes(StandardCharsets.UTF_8));
    }

    private static ResponseStatusException invalidOtp() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid or expired OTP.");
    }

    private static ResponseStatusException tooManyAttempts() {
        return new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                "Too many incorrect attempts. Please request a new OTP.");
    }

    private static ResponseStatusException tooManyRequests(String message) {
        return new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, message);
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }
}
