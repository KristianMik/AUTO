<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

header('Content-Type: application/json; charset=utf-8');

try {
    $user = current_user();

    if (!$user) {
        http_response_code(401);
        echo json_encode(['ok' => false, 'error' => 'Не авторизовано']);
        exit;
    }

    $db = db();

    $stmt = $db->prepare("
        SELECT 
            o.id,
            o.listing_id,
            o.client_id,
            o.inspector_id,
            o.package_id,
            o.car_city,
            o.car_address,
            o.preferred_date,
            o.preferred_time,
            o.client_comment,
            o.status,
            o.total_price_uah,
            o.rejection_reason,
            o.created_at,
            o.assigned_at,
            o.started_at,
            o.completed_at,
            rv.id AS review_id,
            rv.rating AS review_rating,

            l.title,
            l.make,
            l.model,
            l.year,
            l.price_usd,
            l.image,

            i.name AS inspector_name,
            i.email AS inspector_email,
            i.phone AS inspector_phone,

            p.name AS package_name,
            p.code AS package_code,
            p.price_uah AS package_price_uah,

            r.id AS report_id

        FROM inspection_orders o
        LEFT JOIN listings l ON l.id = o.listing_id
        LEFT JOIN users i ON i.id = o.inspector_id
        LEFT JOIN inspection_packages p ON p.id = o.package_id
        LEFT JOIN inspection_reports r ON r.order_id = o.id
        LEFT JOIN inspector_reviews rv ON rv.order_id = o.id

        WHERE o.client_id = ?

        ORDER BY o.created_at DESC
    ");

    $stmt->execute([(int)$user['id']]);
    $orders = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode([
        'ok' => true,
        'data' => $orders
    ]);

} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => 'Помилка сервера: ' . $e->getMessage()
    ]);
}