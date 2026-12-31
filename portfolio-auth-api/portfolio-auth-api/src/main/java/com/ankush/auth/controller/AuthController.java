package com.ankush.auth.controller;

import com.ankush.auth.dto.AuthResponse;
import com.ankush.auth.dto.ChangePasswordRequest;
import com.ankush.auth.dto.ForgotPasswordRequest;
import com.ankush.auth.dto.LoginRequest;
import com.ankush.auth.dto.RegisterRequest;
import com.ankush.auth.dto.ResendOtpRequest;
import com.ankush.auth.dto.ResetPasswordRequest;
import com.ankush.auth.dto.ResendResetOtpRequest;
import com.ankush.auth.dto.UpdateProfileRequest;
import com.ankush.auth.dto.VerifyOtpRequest;
import com.ankush.auth.dto.VerifyResetOtpRequest;
import com.ankush.auth.model.User;
import com.ankush.auth.repository.UserRepository;
import com.ankush.auth.security.JwtService;
import com.ankush.auth.service.OtpService;
import com.ankush.auth.service.PasswordResetService;
import com.ankush.auth.service.TurnstileService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class AuthController {

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final OtpService otpService;
    private final PasswordResetService passwordResetService;
    private final TurnstileService turnstile;

    public AuthController(
            UserRepository users,
            PasswordEncoder encoder,
            JwtService jwt,
            OtpService otpService,
            PasswordResetService passwordResetService,
            TurnstileService turnstile
    ) {
        this.users = users;
        this.encoder = encoder;
        this.jwt = jwt;
        this.otpService = otpService;
        this.passwordResetService = passwordResetService;
        this.turnstile = turnstile;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "ok");
    }

    @PostMapping("/auth/register")
    public ResponseEntity<Map<String, String>> register(
            @Valid @RequestBody RegisterRequest req
    ) {
        String email = normalize(req.email());
        otpService.startRegistration(
                req.name().trim(),
                email,
                req.mobile().trim(),
                req.password()
        );

        Map<String, String> body = new LinkedHashMap<>();
        body.put("message", "OTP sent to your email.");
        body.put("email", OtpService.maskEmail(email));
        return ResponseEntity.ok(body);
    }

    @PostMapping("/auth/verify-otp")
    public Map<String, String> verifyOtp(
            @Valid @RequestBody VerifyOtpRequest req
    ) {
        User user = otpService.verifyAndCreateUser(
                normalize(req.email()),
                req.otp()
        );

        return Map.of(
                "message", "Email verified successfully.",
                "token", jwt.generateToken(user.getEmail())
        );
    }

    @PostMapping("/auth/resend-otp")
    public Map<String, String> resendOtp(
            @Valid @RequestBody ResendOtpRequest req
    ) {
        otpService.resend(normalize(req.email()));
        return Map.of(
                "message",
                "If a registration is pending for this email, a new OTP has been sent."
        );
    }

    @PostMapping("/auth/login")
    public AuthResponse login(
            @Valid @RequestBody LoginRequest req,
            HttpServletRequest http
    ) {
        if (!turnstile.verify(req.turnstileToken(), http.getRemoteAddr())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "CAPTCHA verification failed. Please try again."
            );
        }

        String email = normalize(req.email());
        User user = users.findByEmail(email)
                .filter(u -> encoder.matches(req.password(), u.getPasswordHash()))
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Invalid email or password."
                ));

        return new AuthResponse(
                jwt.generateToken(user.getEmail()),
                user.getName(),
                user.getEmail()
        );
    }

    // =========================================================
    // FORGOT PASSWORD
    // =========================================================

    @PostMapping("/auth/forgot-password")
    public Map<String, String> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest req,
            HttpServletRequest http
    ) {
        if (!turnstile.verify(req.turnstileToken(), http.getRemoteAddr())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "CAPTCHA verification failed. Please try again."
            );
        }

        passwordResetService.start(normalize(req.email()));

        // Deliberately generic: never reveal whether an account exists.
        return Map.of(
                "message",
                "If an account exists for that email, a password reset code has been sent."
        );
    }

    @PostMapping("/auth/verify-reset-otp")
    public Map<String, String> verifyResetOtp(
            @Valid @RequestBody VerifyResetOtpRequest req
    ) {
        String resetToken = passwordResetService.verifyOtp(
                normalize(req.email()),
                req.otp()
        );

        return Map.of("resetToken", resetToken);
    }

    @PostMapping("/auth/resend-reset-otp")
    public Map<String, String> resendResetOtp(
            @Valid @RequestBody ResendResetOtpRequest req
    ) {
        passwordResetService.resend(normalize(req.email()));

        return Map.of(
                "message",
                "If a password reset is pending for this email, a new code has been sent."
        );
    }

    @PostMapping("/auth/reset-password")
    public Map<String, String> resetPassword(
            @Valid @RequestBody ResetPasswordRequest req
    ) {
        passwordResetService.resetPassword(
                normalize(req.email()),
                req.resetToken(),
                req.newPassword()
        );

        return Map.of("message", "Password reset successfully. Please log in again.");
    }

    @GetMapping("/auth/me")
    public Map<String, String> me(Authentication authentication) {
        User user = getAuthenticatedUser(authentication);

        Map<String, String> body = new LinkedHashMap<>();
        body.put("name", user.getName());
        body.put("email", user.getEmail());
        body.put("mobile", user.getMobile());
        body.put("createdAt", user.getCreatedAt().toString());
        return body;
    }

    @PutMapping("/auth/profile")
    public Map<String, String> updateProfile(
            Authentication authentication,
            @Valid @RequestBody UpdateProfileRequest req
    ) {
        User user = getAuthenticatedUser(authentication);
        String name = req.name().trim();
        String mobile = req.mobile().trim();

        if (users.existsByMobileAndIdNot(mobile, user.getId())) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This mobile number is already registered."
            );
        }

        user.setName(name);
        user.setMobile(mobile);
        users.save(user);

        Map<String, String> body = new LinkedHashMap<>();
        body.put("message", "Profile updated successfully.");
        body.put("name", user.getName());
        body.put("email", user.getEmail());
        body.put("mobile", user.getMobile());
        body.put("createdAt", user.getCreatedAt().toString());
        return body;
    }

    @PutMapping("/auth/password")
    public Map<String, String> changePassword(
            Authentication authentication,
            @Valid @RequestBody ChangePasswordRequest req
    ) {
        User user = getAuthenticatedUser(authentication);

        if (!encoder.matches(req.currentPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Current password is incorrect."
            );
        }

        if (encoder.matches(req.newPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "New password must be different from your current password."
            );
        }

        user.setPasswordHash(encoder.encode(req.newPassword()));
        users.save(user);

        return Map.of("message", "Password changed successfully.");
    }

    private User getAuthenticatedUser(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please log in first.");
        }

        return users.findByEmail(normalize(authentication.getName()))
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Account not found. Please log in again."
                ));
    }

    private static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
