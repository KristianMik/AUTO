<?php

declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';
require_method('POST');

$user = current_user();
if (!$user) {
    json_err('Не авторизовано', 401);
}

$in = read_json();

$rawName = $in['name'] ?? null;

$city  = trim((string)($in['city']  ?? ''));
$phone = trim((string)($in['phone'] ?? ''));
$pref  = trim((string)($in['pref']  ?? ''));


$name = null;
if ($rawName !== null) {
    $name = trim((string)$rawName);

    if ($name === '') {
 
        $name = null;
    } elseif (mb_strlen($name) < 2) {
        json_err('Імʼя закоротке', 422);
    }
}

$pdo = db();

try {
    if ($name !== null) {

        $st = $pdo->prepare(
            'UPDATE users
             SET name = ?, city = ?, phone = ?, pref = ?, updated_at = NOW()
             WHERE id = ?'
        );
        $st->execute([$name, $city, $phone, $pref, $user['id']]);
    } else {

        $st = $pdo->prepare(
            'UPDATE users
             SET city = ?, phone = ?, pref = ?, updated_at = NOW()
             WHERE id = ?'
        );
        $st->execute([$city, $phone, $pref, $user['id']]);
    }

    $updated = current_user();
    json_ok(['user' => $updated]);

} catch (Throwable $e) {
    json_err('DB error: ' . $e->getMessage(), 500);
}
