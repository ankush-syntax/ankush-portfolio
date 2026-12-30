package com.ankush.auth.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Service
public class TurnstileService {

    private static final Logger log = LoggerFactory.getLogger(TurnstileService.class);

    private static final String VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

    private final String secretKey;
    private final RestClient restClient;

    public TurnstileService(@Value("${app.turnstile.secret-key}") String secretKey) {
        this.secretKey = secretKey;

        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5000);
        factory.setReadTimeout(5000);
        this.restClient = RestClient.builder().requestFactory(factory).build();
    }

    /**
     * Asks Cloudflare whether the token from the login page is genuine.
     * Fails closed: a missing secret key, a network error or any doubt means "not verified".
     */
    public boolean verify(String token, String remoteIp) {
        if (token == null || token.isBlank() || token.length() > 2048) {
            return false;
        }
        if (secretKey == null || secretKey.isBlank()) {
            log.error("TURNSTILE_SECRET_KEY is not set, so every login is rejected.");
            return false;
        }

        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("secret", secretKey);
        form.add("response", token);
        if (remoteIp != null && !remoteIp.isBlank()) {
            form.add("remoteip", remoteIp);
        }

        try {
            JsonNode result = restClient.post()
                    .uri(VERIFY_URL)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .body(JsonNode.class);

            boolean success = result != null && result.path("success").asBoolean(false);
            if (!success) {
                log.warn("Turnstile rejected a token: {}", result == null ? "no response" : result.path("error-codes"));
            }
            return success;
        } catch (RestClientException e) {
            log.error("Could not reach Cloudflare Turnstile: {}", e.getMessage());
            return false;
        }
    }
}
