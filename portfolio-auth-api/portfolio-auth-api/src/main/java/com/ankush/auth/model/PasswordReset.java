package com.ankush.auth.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(
        name = "password_resets",
        indexes = {
                @Index(name = "idx_password_resets_expires_at", columnList = "expires_at"),
                @Index(name = "idx_password_resets_last_sent_at", columnList = "last_sent_at")
        }
)
public class PasswordReset {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 254)
    private String email;

    @Column(name = "otp_hash", length = 64)
    private String otpHash;

    @Column(name = "expires_at")
    private Instant expiresAt;

    @Column(nullable = false)
    private int attempts;

    @Column(name = "last_sent_at")
    private Instant lastSentAt;

    @Column(name = "send_count", nullable = false)
    private int sendCount;

    @Column(name = "send_window_start")
    private Instant sendWindowStart;

    @Column(name = "reset_token_hash", length = 64)
    private String resetTokenHash;

    @Column(name = "reset_token_expires_at")
    private Instant resetTokenExpiresAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    protected PasswordReset() {}

    public PasswordReset(String email, Instant now) {
        this.email = email;
        this.lastSentAt = now;
        this.sendWindowStart = now;
        this.sendCount = 0;
        this.attempts = 0;
    }

    public Long getId() { return id; }
    public String getEmail() { return email; }
    public String getOtpHash() { return otpHash; }
    public Instant getExpiresAt() { return expiresAt; }
    public int getAttempts() { return attempts; }
    public Instant getLastSentAt() { return lastSentAt; }
    public int getSendCount() { return sendCount; }
    public Instant getSendWindowStart() { return sendWindowStart; }
    public String getResetTokenHash() { return resetTokenHash; }
    public Instant getResetTokenExpiresAt() { return resetTokenExpiresAt; }

    public void setOtpHash(String otpHash) { this.otpHash = otpHash; }
    public void setExpiresAt(Instant expiresAt) { this.expiresAt = expiresAt; }
    public void setAttempts(int attempts) { this.attempts = attempts; }
    public void setLastSentAt(Instant lastSentAt) { this.lastSentAt = lastSentAt; }
    public void setSendCount(int sendCount) { this.sendCount = sendCount; }
    public void setSendWindowStart(Instant sendWindowStart) { this.sendWindowStart = sendWindowStart; }
    public void setResetTokenHash(String resetTokenHash) { this.resetTokenHash = resetTokenHash; }
    public void setResetTokenExpiresAt(Instant resetTokenExpiresAt) { this.resetTokenExpiresAt = resetTokenExpiresAt; }
}
