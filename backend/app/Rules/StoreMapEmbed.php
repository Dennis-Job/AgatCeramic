<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Translation\PotentiallyTranslatedString;

final readonly class StoreMapEmbed implements ValidationRule
{
    public const array PROVIDERS = [
        'yandex' => 'Яндекс Карты',
        'two_gis' => '2ГИС',
        'google' => 'Google Maps',
    ];

    public const int MAX_LENGTH = 16384;

    private const array ENDPOINTS = [
        'yandex' => [
            'api-maps.yandex.ru' => '~\A/frame/v1/-/[A-Za-z0-9_-]+/?(?:\?.*)?\z~',
            'yandex.ru' => '~\A/map-widget/v1/?\?.+\z~',
        ],
        'two_gis' => [
            'platform.2gis.ru' => '~\A/api/map-constructor/widget\?.+\z~',
            'makemap.2gis.ru' => '~\A/widget\?.+\z~',
            'widgets.2gis.com' => '~\A/widget\?.+\z~',
        ],
        'google' => [
            'www.google.com' => '~\A/maps/embed(?:/v1/(?:place|view|directions|streetview|search))?/?\?.+\z~',
        ],
    ];

    public function __construct(private string $provider) {}

    /**
     * @param  Closure(string): PotentiallyTranslatedString  $fail
     */
    #[\Override]
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value) || ! $this->matches($value)) {
            $fail('Укажите HTTPS-ссылку для встраивания из сервиса '.self::PROVIDERS[$this->provider].'.');
        }
    }

    private function matches(string $url): bool
    {
        if (str_contains($url, '\\') || preg_match('/[\x00-\x20\x7f<>"]/u', $url) !== 0) {
            return false;
        }

        $parts = parse_url($url);
        if ($parts === false || strtolower($parts['scheme'] ?? '') !== 'https'
            || isset($parts['user']) || isset($parts['pass']) || isset($parts['fragment'])
            || ($parts['port'] ?? 443) !== 443) {
            return false;
        }

        $pattern = self::ENDPOINTS[$this->provider][strtolower($parts['host'] ?? '')] ?? null;
        $endpoint = ($parts['path'] ?? '').(isset($parts['query']) ? '?'.$parts['query'] : '');

        return $pattern !== null && preg_match($pattern, $endpoint) === 1;
    }
}
