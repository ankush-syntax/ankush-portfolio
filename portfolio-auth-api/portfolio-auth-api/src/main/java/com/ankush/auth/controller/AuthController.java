package com.ankush.auth.controller;

import com.ankush.auth.dto.AuthResponse;
import com.ankush.auth.dto.LoginRequest;
import com.ankush.auth.dto.RegisterRequest;
import com.ankush.auth.dto.ResendOtpRequest;
import com.ankush.auth.dto.VerifyOtpRequest;
import com.ankush.auth.model.User;
import com.ankush.auth.repository.UserRepository;
import com.ankush.auth.security.JwtService;
import com.ankush.auth.service.OtpService;
import com.ankush.auth.service.TurnstileService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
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
    private final TurnstileService turnstile;

    public AuthController(UserRepository users,
                          PasswordEncoder encoder,
                          JwtService jwt,
                          OtpService otpService,
                          TurnstileService turnstile) {
        this.users = users;
        this.encoder = encoder;
        this.jwt = jwt;
        this.otpService = otpService;
        this.turnstile = turnstile;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "ok");
    }

    /** Step 1 of registration: checks the details and emails an OTP. No user and no token yet. */
    @PostMapping("/auth/register")
    public ResponseEntity<Map<String, String>> register(@Valid @RequestBody RegisterRequest req) {
        String email = normalize(req.email());

        otpService.startRegistration(req.name().trim(), email, req.mobile().trim(), req.password());

        Map<String, String> body = new LinkedHashMap<>();
        body.put("message", "OTP sent to your email.");
        body.put("email", OtpService.maskEmail(email));
        return ResponseEntity.ok(body);
    }

    /** Step 2 of registration: correct OTP creates the user and returns the JWT. */
    @PostMapping("/auth/verify-otp")
    public Map<String, String> verifyOtp(@Valid @RequestBody VerifyOtpRequest req) {
        User user = otpService.verifyAndCreateUser(normalize(req.email()), req.otp());

        Map<String, String> body = new LinkedHashMap<>();
        body.put("message", "Email verified successfully.");
        body.put("token", jwt.generateToken(user.getEmail()));
        return body;
    }

    @PostMapping("/auth/resend-otp")
    public Map<String, String> resendOtp(@Valid @RequestBody ResendOtpRequest req) {
        otpService.resend(normalize(req.email()));
        return Map.of("message", "If a registration is pending for this email, a new OTP has been sent.");
    }

    /** Login needs the Turnstile CAPTCHA, but no OTP. */
    @PostMapping("/auth/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest req, HttpServletRequest http) {
        if (!turnstile.verify(req.turnstileToken(), http.getRemoteAddr())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "CAPTCHA verification failed. Please try again.");
        }

        String email = normalize(req.email());

        // Same message for "no such email" and "wrong password" so nobody can probe which emails exist
        User user = users.findByEmail(email)
                .filter(u -> encoder.matches(req.password(), u.getPasswordHash()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password."));

        return new AuthResponse(jwt.generateToken(user.getEmail()), user.getName(), user.getEmail());
    }

    /** Needs a valid token. Returns who is logged in. */
    @GetMapping("/auth/me")
    public Map<String, String> me(Authentication authentication) {
        User user = users.findByEmail(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED, "Account not found. Please log in again."));
        return Map.of("name", user.getName(), "email", user.getEmail());
    }

    private static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
