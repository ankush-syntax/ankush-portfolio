FORGOT PASSWORD FEATURE

This package adds:
- POST /api/auth/forgot-password
- POST /api/auth/verify-reset-otp
- POST /api/auth/resend-reset-otp
- POST /api/auth/reset-password

Backend changes:
REPLACE:
- src/main/java/com/ankush/auth/controller/AuthController.java
- src/main/java/com/ankush/auth/config/SecurityConfig.java
- src/main/java/com/ankush/auth/service/EmailService.java

CREATE:
- src/main/java/com/ankush/auth/service/PasswordResetService.java
- src/main/java/com/ankush/auth/model/PasswordReset.java
- src/main/java/com/ankush/auth/repository/PasswordResetRepository.java
- src/main/java/com/ankush/auth/dto/ForgotPasswordRequest.java
- src/main/java/com/ankush/auth/dto/VerifyResetOtpRequest.java
- src/main/java/com/ankush/auth/dto/ResetPasswordRequest.java
- src/main/java/com/ankush/auth/dto/ResendResetOtpRequest.java

Existing registration OTP files are intentionally not changed.

Frontend changes:
REPLACE:
- frontend/index.html
- frontend/auth.js
- frontend/auth.css

No new environment variables are required.
The existing BREVO_API_KEY, MAIL_FROM, TURNSTILE_SECRET_KEY and JWT_SECRET are reused.

Security:
- 6-digit SecureRandom OTP
- OTP HMAC hash only
- 5-minute OTP expiry
- 5 verification attempts
- 60-second resend cooldown
- 3 sends per 10 minutes
- CAPTCHA on initial reset request
- generic response to avoid email enumeration
- short-lived one-time reset token after OTP verification
- reset token stored only as an HMAC hash
- BCrypt password storage
- no JWT is issued by the reset flow
