<?php

return [
    'enabled' => env('SEO_AI_ENABLED', false) === true,
    'base_url' => (string) env('SEO_AI_BASE_URL', ''),
    'model' => (string) env('SEO_AI_MODEL', ''),
    'api_key' => env('SEO_AI_API_KEY'),
    'timeout' => (int) env('SEO_AI_TIMEOUT_SECONDS', 30),
];
