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
    $pdo->beginTransaction();

    if ($name !== null) {
        $st = $pdo->prepare("
            UPDATE users
            SET name = ?,
                city = ?,
                phone = ?,
                pref = ?,
                updated_at = NOW()
            WHERE id = ?
        ");

        $st->execute([
            $name,
            $city,
            $phone,
            $pref,
            (int)$user['id']
        ]);
    } else {
        $st = $pdo->prepare("
            UPDATE users
            SET city = ?,
                phone = ?,
                pref = ?,
                updated_at = NOW()
            WHERE id = ?
        ");

        $st->execute([
            $city,
            $phone,
            $pref,
            (int)$user['id']
        ]);
    }

    $st = $pdo->prepare("
        INSERT INTO user_profiles
            (user_id, city, phone, pref, updated_at)
        VALUES
            (?, ?, ?, ?, NOW())
        ON DUPLICATE KEY UPDATE
            city = VALUES(city),
            phone = VALUES(phone),
            pref = VALUES(pref),
            updated_at = NOW()
    ");

    $st->execute([
        (int)$user['id'],
        $city,
        $phone,
        $pref
    ]);

    $st = $pdo->prepare("
        SELECT 
            u.id,
            u.name,
            u.email,
            COALESCE(NULLIF(up.city, ''), u.city) AS city,
            COALESCE(NULLIF(up.phone, ''), u.phone) AS phone,
            COALESCE(NULLIF(up.pref, ''), u.pref) AS pref,
            u.lat,
            u.lng,
            u.balance_uah,
            u.role,
            u.created_at,
            u.updated_at
        FROM users u
        LEFT JOIN user_profiles up ON up.user_id = u.id
        WHERE u.id = ?
        LIMIT 1
    ");

    $st->execute([(int)$user['id']]);
    $updated = $st->fetch(PDO::FETCH_ASSOC);

    $pdo->commit();

    json_ok(['user' => $updated]);

} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }

    json_err('DB error: ' . $e->getMessage(), 500);
}