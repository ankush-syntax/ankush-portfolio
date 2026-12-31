package com.ankush.auth.service;

import com.ankush.auth.model.PasswordReset;
import com.ankush.auth.model.User;
import com.ankush.auth.repository.PasswordResetRepository;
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
import java.util.Base64;
import java.util.HexFormat;

@Service
public class PasswordResetService {

    private static final Duration OTP_VALID_FOR = Duration.ofMinutes(5);
    private static final Duration RESEND_COOLDOWN = Duration.ofSeconds(60);
    private static final Duration RATE_WINDOW = Duration.ofMinutes(10);
    private static final Duration RESET_TOKEN_VALID_FOR = Duration.ofMinutes(10);
    private static final Duration KEEP_RESET_FOR = Duration.ofHours(24);
    private static final int MAX_SENDS_PER_WINDOW = 3;
    private static final int MAX_ATTEMPTS = 5;

    private static final SecureRandom RANDOM = new SecureRandom();

    private final PasswordResetRepository resets;
    private final UserRepository users;
    private final EmailService emailService;
    private final PasswordEncoder encoder;
    private final byte[] hmacKey;

    public PasswordResetService(
            PasswordResetRepository resets,
            UserRepository users,
            EmailService emailService,
            PasswordEncoder encoder,
            @Value("${app.jwt.secret}") String secret
    ) {
        this.resets = resets;
        this.users = users;
        this.emailService = emailService;
        this.encoder = encoder;
        this.hmacKey = ("password-reset-hmac-key:" + secret)
                .getBytes(StandardCharsets.UTF_8);
    }

    /**
     * Starts a password reset. The caller always returns a generic message,
     * whether or not the email belongs to an account.
     */
    public void start(String email) {
        Instant now = Instant.now();
        resets.deleteStale(now.minus(KEEP_RESET_FOR));

        User user = users.findByEmail(email).orElse(null);
        if (user == null) {
            return;
        }

        PasswordReset reset = resets.findByEmail(email).orElse(null);
        if (reset != null) {
            enforceSendLimits(reset, now);
        } else {
            reset = new PasswordReset(email, now);
        }

        String otp = generateOtp();

        // Send first. If Brevo fails, the rate-limit window is not consumed.
        emailService.sendPasswordResetOtp(email, user.getName(), otp);

        reset.setOtpHash(hash("otp", email, otp));
        reset.setExpiresAt(now.plus(OTP_VALID_FOR));
        reset.setAttempts(0);
        reset.setResetTokenHash(null);
        reset.setResetTokenExpiresAt(null);

        if (Duration.between(reset.getSendWindowStart(), now).compareTo(RATE_WINDOW) >= 0) {
            reset.setSendWindowStart(now);
            reset.setSendCount(1);
        } else {
            reset.setSendCount(reset.getSendCount() + 1);
        }
        reset.setLastSentAt(now);

        resets.save(reset);
    }

    /** Verifies the OTP and returns a short-lived one-time reset token. */
    public String verifyOtp(String email, String otp) {
        Instant now = Instant.now();
        PasswordReset reset = resets.findByEmail(email).orElseThrow(this::invalidOtp);

        if (reset.getOtpHash() == null || reset.getExpiresAt() == null || now.isAfter(reset.getExpiresAt())) {
            throw invalidOtp();
        }

        if (resets.incrementAttempts(reset.getId(), MAX_ATTEMPTS) == 0) {
            resets.invalidateOtp(reset.getId());
            throw tooManyAttempts();
        }

        if (!matches("otp", email, otp, reset.getOtpHash())) {
            if (reset.getAttempts() + 1 >= MAX_ATTEMPTS) {
                resets.invalidateOtp(reset.getId());
            }
            throw invalidOtp();
        }

        if (users.findByEmail(email).isEmpty()) {
            throw invalidOtp();
        }

        String rawToken = generateResetToken();
        reset.setOtpHash(null);
        reset.setExpiresAt(null);
        reset.setAttempts(0);
        reset.setResetTokenHash(hash("token", email, rawToken));
        reset.setResetTokenExpiresAt(now.plus(RESET_TOKEN_VALID_FOR));
        resets.save(reset);

        return rawToken;
    }

    /** Resends a reset OTP, if the account exists and rate limits allow it. */
    public void resend(String email) {
        Instant now = Instant.now();
        PasswordReset reset = resets.findByEmail(email).orElse(null);
        User user = users.findByEmail(email).orElse(null);

        if (reset == null || user == null) {
            return;
        }

        enforceSendLimits(reset, now);

        String otp = generateOtp();
        emailService.sendPasswordResetOtp(email, user.getName(), otp);

        reset.setOtpHash(hash("otp", email, otp));
        reset.setExpiresAt(now.plus(OTP_VALID_FOR));
        reset.setAttempts(0);
        reset.setResetTokenHash(null);
        reset.setResetTokenExpiresAt(null);

        if (Duration.between(reset.getSendWindowStart(), now).compareTo(RATE_WINDOW) >= 0) {
            reset.setSendWindowStart(now);
            reset.setSendCount(1);
        } else {
            reset.setSendCount(reset.getSendCount() + 1);
        }
        reset.setLastSentAt(now);

        resets.save(reset);
    }

    public void resetPassword(String email, String resetToken, String newPassword) {
        Instant now = Instant.now();
        PasswordReset reset = resets.findByEmail(email)
                .orElseThrow(PasswordResetService::invalidResetToken);

        if (reset.getResetTokenHash() == null ||
                reset.getResetTokenExpiresAt() == null ||
                now.isAfter(reset.getResetTokenExpiresAt()) ||
                !matches("token", email, resetToken, reset.getResetTokenHash())) {
            throw invalidResetToken();
        }

        User user = users.findByEmail(email)
                .orElseThrow(PasswordResetService::invalidResetToken);

        if (encoder.matches(newPassword, user.getPasswordHash())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "New password must be different from your current password."
            );
        }

        user.setPasswordHash(encoder.encode(newPassword));
        users.save(user);

        // One-time token: it cannot be reused after a successful reset.
        reset.setResetTokenHash(null);
        reset.setResetTokenExpiresAt(null);
        reset.setOtpHash(null);
        reset.setExpiresAt(null);
        resets.save(reset);
    }

    private void enforceSendLimits(PasswordReset reset, Instant now) {
        if (reset.getLastSentAt() != null) {
            long sinceLast = Duration.between(reset.getLastSentAt(), now).getSeconds();
            if (sinceLast < RESEND_COOLDOWN.getSeconds()) {
                long wait = RESEND_COOLDOWN.getSeconds() - sinceLast;
                throw tooManyRequests("Please wait " + wait + " seconds before requesting a new OTP.");
            }
        }

        if (reset.getSendWindowStart() != null) {
            Duration inWindow = Duration.between(reset.getSendWindowStart(), now);
            if (inWindow.compareTo(RATE_WINDOW) < 0 && reset.getSendCount() >= MAX_SENDS_PER_WINDOW) {
                long waitSeconds = RATE_WINDOW.getSeconds() - inWindow.getSeconds();
                long waitMinutes = Math.max(1, (waitSeconds + 59) / 60);
                throw tooManyRequests("Too many password reset requests. Please try again in " + waitMinutes + " minute(s).");
            }
        }
    }

    private static String generateOtp() {
        return String.format("%06d", RANDOM.nextInt(1_000_000));
    }

    private static String generateResetToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String hash(String purpose, String email, String value) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(hmacKey, "HmacSHA256"));
            byte[] digest = mac.doFinal(
                    (purpose + ":" + email + ":" + value)
                            .getBytes(StandardCharsets.UTF_8)
            );
            return HexFormat.of().formatHex(digest);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC-SHA256 is not available", e);
        }
    }

    private boolean matches(String purpose, String email, String value, String storedHash) {
        return MessageDigest.isEqual(
                hash(purpose, email, value).getBytes(StandardCharsets.UTF_8),
                storedHash.getBytes(StandardCharsets.UTF_8)
        );
    }

    private ResponseStatusException invalidOtp() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid or expired OTP.");
    }

    private ResponseStatusException tooManyAttempts() {
        return new ResponseStatusException(
                HttpStatus.TOO_MANY_REQUESTS,
                "Too many incorrect attempts. Please request a new OTP."
        );
    }

    private static ResponseStatusException tooManyRequests(String message) {
        return new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, message);
    }

    private static ResponseStatusException invalidResetToken() {
        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "This password reset session is invalid or expired. Please start again."
        );
    }
}
