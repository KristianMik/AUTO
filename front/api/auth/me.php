<?php
declare(strict_types=1);

require __DIR__ . '/../_bootstrap.php';

require_method('GET');

header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');

$user = current_user();

if (!$user) {
    json_err('Не авторизовано', 401);
}

$db = db();

$stmt = $db->prepare("
    SELECT 
        u.id,
        u.name,
        u.email,
        u.city,
        u.phone,
        u.pref,
        u.lat,
        u.lng,
        u.balance_uah,
        u.role,
        u.created_at,
        u.updated_at,

        ip.rating AS inspector_rating,
        ip.completed_orders AS inspector_completed_orders

    FROM users u

    LEFT JOIN inspector_profiles ip
        ON ip.user_id = u.id

    WHERE u.id = ?

    LIMIT 1
");

$stmt->execute([(int)$user['id']]);

$freshUser = $stmt->fetch(PDO::FETCH_ASSOC);

if (!$freshUser) {
    json_err('Користувача не знайдено', 404);
}

json_ok([
    'user' => $freshUser
]);