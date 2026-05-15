<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

header('Content-Type: application/json; charset=utf-8');

try {
    $db = db();

    $city = trim((string)($_GET['city'] ?? ''));

    if ($city === '') {
        echo json_encode([
            'ok' => true,
            'data' => []
        ]);
        exit;
    }

    $stmt = $db->prepare("
        SELECT 
            u.id,
            u.name,
            u.city,
            ip.rating,
            ip.completed_orders
        FROM users u
        JOIN inspector_profiles ip ON ip.user_id = u.id
        WHERE u.role = 'inspector'
          AND ip.is_available = 1
          AND LOWER(TRIM(u.city)) = LOWER(TRIM(?))
        ORDER BY ip.rating DESC, ip.completed_orders DESC
        LIMIT 20
    ");

    $stmt->execute([$city]);
    $items = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode([
        'ok' => true,
        'data' => $items
    ]);

} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => 'Помилка сервера: ' . $e->getMessage()
    ]);
}