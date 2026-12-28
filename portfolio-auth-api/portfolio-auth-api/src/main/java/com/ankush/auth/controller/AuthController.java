package com.ankush.auth.controller;

import com.ankush.auth.dto.AuthResponse;
import com.ankush.auth.dto.LoginRequest;
import com.ankush.auth.dto.RegisterRequest;
import com.ankush.auth.model.User;
import com.ankush.auth.repository.UserRepository;
import com.ankush.auth.security.JwtService;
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

import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class AuthController {

    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final JwtService jwt;

    public AuthController(UserRepository users, PasswordEncoder encoder, JwtService jwt) {
        this.users = users;
        this.encoder = encoder;
        this.jwt = jwt;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "ok");
    }

    @PostMapping("/auth/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest req) {
        String email = normalize(req.email());

        if (users.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with this email already exists.");
        }

        if (users.existsByMobile(req.mobile())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with this mobile number already exists.");
        }

        User user = users.save(new User(req.name().trim(), email, req.mobile().trim(), encoder.encode(req.password())));
        AuthResponse body = new AuthResponse(jwt.generateToken(user.getEmail()), user.getName(), user.getEmail());
        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @PostMapping("/auth/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest req) {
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
