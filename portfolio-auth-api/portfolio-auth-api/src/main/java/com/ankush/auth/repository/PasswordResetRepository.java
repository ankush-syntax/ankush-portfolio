package com.ankush.auth.repository;

import com.ankush.auth.model.PasswordReset;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;

public interface PasswordResetRepository extends JpaRepository<PasswordReset, Long> {

    Optional<PasswordReset> findByEmail(String email);

    @Modifying
    @Transactional
    @Query("update PasswordReset p set p.attempts = p.attempts + 1 where p.id = :id and p.attempts < :max")
    int incrementAttempts(@Param("id") Long id, @Param("max") int max);

    @Modifying
    @Transactional
    @Query("update PasswordReset p set p.otpHash = null where p.id = :id")
    int invalidateOtp(@Param("id") Long id);

    @Modifying
    @Transactional
    @Query("delete from PasswordReset p where (p.lastSentAt is not null and p.lastSentAt < :cutoff) or (p.resetTokenExpiresAt is not null and p.resetTokenExpiresAt < :cutoff)")
    int deleteStale(@Param("cutoff") Instant cutoff);
}
