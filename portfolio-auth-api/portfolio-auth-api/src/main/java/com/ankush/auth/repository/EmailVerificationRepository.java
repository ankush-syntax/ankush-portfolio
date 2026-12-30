package com.ankush.auth.repository;

import com.ankush.auth.model.EmailVerification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;

public interface EmailVerificationRepository extends JpaRepository<EmailVerification, Long> {

    Optional<EmailVerification> findByEmail(String email);

    /**
     * Counts one OTP attempt, atomically in the database, but only while fewer than {@code max}
     * attempts were used. Returns 0 when the limit is already reached. Because the counter is
     * bumped before the code is compared, parallel guesses cannot beat the limit.
     */
    @Modifying
    @Transactional
    @Query("update EmailVerification v set v.attempts = v.attempts + 1 where v.id = :id and v.attempts < :max")
    int incrementAttempts(@Param("id") Long id, @Param("max") int max);

    /** Makes the current OTP unusable. */
    @Modifying
    @Transactional
    @Query("update EmailVerification v set v.otpHash = null where v.id = :id")
    int invalidateOtp(@Param("id") Long id);

    /** Removes old pending registrations. */
    @Modifying
    @Transactional
    @Query("delete from EmailVerification v where v.lastSentAt < :cutoff")
    int deleteStale(@Param("cutoff") Instant cutoff);
}
