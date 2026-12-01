<?php

namespace App\Support;

final class SeoRedirectPath
{
    public const PATTERN = '/\A\/(?:[a-z0-9]+(?:[-._][a-z0-9]+)*(?:\/[a-z0-9]+(?:[-._][a-z0-9]+)*)*)?\z/';

    public const FIXED_CMS_SLUGS = ['/' => 'home', '/about' => 'about', '/contacts' => 'contacts'];

    public const SLIDER_API_PREFIX = '/api/v1/sliders/';

    public static function isLocal(string $path): bool
    {
        return strlen($path) <= 1024 && preg_match(self::PATTERN, $path) === 1;
    }

    public static function canBeStorefrontSource(string $path): bool
    {
        if (! self::isLocal($path) || isset(self::FIXED_CMS_SLUGS[$path])) {
            return false;
        }

        if (in_array($path, [
            '/home', '/catalog', '/cart', '/checkout', '/privacy-policy', '/personal-data',
            '/robots.txt', '/sitemap.xml', '/favicon.ico',
        ], true)) {
            return false;
        }

        return ! in_array(explode('/', $path)[1], ['admin', 'api', 'preview', 'storage'], true);
    }
}
