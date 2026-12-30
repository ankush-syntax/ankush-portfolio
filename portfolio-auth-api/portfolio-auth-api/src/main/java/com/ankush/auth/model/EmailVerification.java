package com.ankush.auth.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.time.Instant;

/**
 * A registration that is waiting for its email OTP.
 * The real User is only created after the OTP is verified.
 * One row per email address. The raw password and raw OTP are never stored.
 */
@Entity
@Table(
        name = "email_verifications",
        indexes = {
                @Index(name = "idx_email_verifications_expires_at", columnList = "expires_at"),
                @Index(name = "idx_email_verifications_last_sent_at", columnList = "last_sent_at")
        }
)
public class EmailVerification {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 254)
    private String email;

    @Column(nullable = false, length = 60)
    private String name;

    @Column(nullable = false, length = 10)
    private String mobile;

    /** BCrypt hash of the password. Cleared once the account is created. */
    @Column(name = "password_hash")
    private String passwordHash;

    /** HMAC-SHA256 of the OTP (hex). Null when the OTP has been invalidated or used. */
    @Column(name = "otp_hash", length = 64)
    private String otpHash;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(nullable = false)
    private int attempts;

    @Column(nullable = false)
    private boolean verified;

    @Column(name = "last_sent_at", nullable = false)
    private Instant lastSentAt;

    /** How many OTP emails were sent in the current rate-limit window. */
    @Column(name = "send_count", nullable = false)
    private int sendCount;

    @Column(name = "send_window_start", nullable = false)
    private Instant sendWindowStart;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    protected EmailVerification() {
        // needed by JPA
    }

    public EmailVerification(String email, Instant now) {
        this.email = email;
        this.expiresAt = now;
        this.lastSentAt = now;
        this.sendWindowStart = now;
        this.sendCount = 0;
        this.attempts = 0;
        this.verified = false;
    }

    public Long getId() { return id; }
    public String getEmail() { return email; }
    public String getName() { return name; }
    public String getMobile() { return mobile; }
    public String getPasswordHash() { return passwordHash; }
    public String getOtpHash() { return otpHash; }
    public Instant getExpiresAt() { return expiresAt; }
    public int getAttempts() { return attempts; }
    public boolean isVerified() { return verified; }
    public Instant getLastSentAt() { return lastSentAt; }
    public int getSendCount() { return sendCount; }
    public Instant getSendWindowStart() { return sendWindowStart; }
    public Instant getCreatedAt() { return createdAt; }

    public void setName(String name) { this.name = name; }
    public void setMobile(String mobile) { this.mobile = mobile; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }
    public void setOtpHash(String otpHash) { this.otpHash = otpHash; }
    public void setExpiresAt(Instant expiresAt) { this.expiresAt = expiresAt; }
    public void setAttempts(int attempts) { this.attempts = attempts; }
    public void setVerified(boolean verified) { this.verified = verified; }
    public void setLastSentAt(Instant lastSentAt) { this.lastSentAt = lastSentAt; }
    public void setSendCount(int sendCount) { this.sendCount = sendCount; }
    public void setSendWindowStart(Instant sendWindowStart) { this.sendWindowStart = sendWindowStart; }
}
