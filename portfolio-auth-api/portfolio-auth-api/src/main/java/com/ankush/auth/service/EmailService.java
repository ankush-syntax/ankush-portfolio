package com.ankush.auth.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@Service
public class EmailService {

    private static final Logger log =
            LoggerFactory.getLogger(EmailService.class);

    private static final String BREVO_EMAIL_API =
            "https://api.brevo.com/v3/smtp/email";

    private final RestClient restClient;
    private final String apiKey;
    private final String from;

    public EmailService(
            RestClient.Builder restClientBuilder,
            @Value("${app.brevo.api-key}") String apiKey,
            @Value("${app.mail.from}") String from
    ) {
        this.restClient = restClientBuilder.build();
        this.apiKey = apiKey;
        this.from = from;
    }

    /**
     * Sends the 6-digit OTP through Brevo HTTPS API.
     * The OTP is never logged.
     */
    public void sendOtp(String to, String name, String otp) {

        if (apiKey == null || apiKey.isBlank()) {
            log.error("Brevo API key is not configured.");

            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Email service is not configured."
            );
        }

        if (from == null || from.isBlank()) {
            log.error("Mail sender address is not configured.");

            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Email service is not configured."
            );
        }

        String greeting =
                (name == null || name.isBlank())
                        ? "Hello,"
                        : "Hi " + name.trim() + ",";

        String body =
                greeting + "\n\n"
                        + "Your verification code is: " + otp + "\n\n"
                        + "This code expires in 5 minutes.\n\n"
                        + "If you did not try to create an account, "
                        + "you can safely ignore this email.\n"
                        + "Never share this code with anyone.\n\n"
                        + "Ankush Patel Portfolio";

        Map<String, Object> requestBody = Map.of(
                "sender", Map.of(
                        "name", "Ankush Patel | Portfolio | DoNotReply",
                        "email", from
                ),
                "to", new Object[]{
                        Map.of(
                                "email", to
                        )
                },
                "subject", "Verify your account",
                "textContent", body
        );

        try {

            restClient.post()
                    .uri(BREVO_EMAIL_API)
                    .header("api-key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(requestBody)
                    .retrieve()
                    .toBodilessEntity();

        } catch (RestClientException e) {

            // Never log the OTP or Brevo API key.
            log.error(
                    "Could not send verification email through Brevo API: {}",
                    e.getMessage()
            );

            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "We could not send the verification email. Please try again later."
            );
        }
    }
}