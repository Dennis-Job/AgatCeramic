<?php

declare(strict_types=1);

use AgatCeramic\Architecture\ArchitectureGuard;

$root = dirname(__DIR__, 2);
require $root.'/backend/vendor/autoload.php';
require $root.'/backend/scripts/architecture/ArchitectureGuard.php';

// Analyse source snapshots with today's rules. Do not execute code from the base revision.
$report = (new ArchitectureGuard($argv[1]))->inspect();
echo json_encode($report, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
