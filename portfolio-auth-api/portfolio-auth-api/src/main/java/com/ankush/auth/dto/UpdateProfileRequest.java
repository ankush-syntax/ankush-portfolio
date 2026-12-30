package com.ankush.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateProfileRequest(

        @NotBlank(message = "Name is required.")
        @Size(
                max = 60,
                message = "Name must be 60 characters or less."
        )
        String name,

        @NotBlank(message = "Mobile number is required.")
        @Pattern(
                regexp = "^[0-9]{10}$",
                message = "Mobile number must be exactly 10 digits."
        )
        String mobile
) {
}