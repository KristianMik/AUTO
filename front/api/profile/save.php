<?php
// front/api/profile/save.php
declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';
require_method('POST');

$user = current_user();
if (!$user) {
    json_err('Не авторизовано', 401);
}

$in = read_json();

// сире значення name (може бути null)
$rawName = $in['name'] ?? null;

$city  = trim((string)($in['city']  ?? ''));
$phone = trim((string)($in['phone'] ?? ''));
$pref  = trim((string)($in['pref']  ?? ''));

// готуємо name:
//  - null  → не змінюємо імʼя
//  - ''    → теж не змінюємо імʼя
//  - <2 символів → помилка
$name = null;
if ($rawName !== null) {
    $name = trim((string)$rawName);

    if ($name === '') {
        // вважаємо, що імʼя не треба міняти
        $name = null;
    } elseif (mb_strlen($name) < 2) {
        json_err('Імʼя закоротке', 422);
    }
}

$pdo = db();

try {
    if ($name !== null) {
        // оновлюємо все, включно з імʼям
        $st = $pdo->prepare(
            'UPDATE users
             SET name = ?, city = ?, phone = ?, pref = ?, updated_at = NOW()
             WHERE id = ?'
        );
        $st->execute([$name, $city, $phone, $pref, $user['id']]);
    } else {
        // імʼя не чіпаємо – тільки місто/телефон/побажання
        $st = $pdo->prepare(
            'UPDATE users
             SET city = ?, phone = ?, pref = ?, updated_at = NOW()
             WHERE id = ?'
        );
        $st->execute([$city, $phone, $pref, $user['id']]);
    }

    // перечитуємо користувача з БД, щоб віддати свіжі дані
    $updated = current_user();
    json_ok(['user' => $updated]);

} catch (Throwable $e) {
    json_err('DB error: ' . $e->getMessage(), 500);
}
