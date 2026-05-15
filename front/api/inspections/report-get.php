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

    $orderId = (int)($_GET['order_id'] ?? 0);

    if ($orderId <= 0) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Некоректний order_id']);
        exit;
    }

    $stmt = $db->prepare("
        SELECT 
            r.id,
            r.order_id,
            r.overall_condition,
            r.final_comment,
            r.created_at
        FROM inspection_reports r
        JOIN inspection_orders o ON o.id = r.order_id
        WHERE r.order_id = ?
          AND (o.client_id = ? OR o.inspector_id = ?)
        LIMIT 1
    ");

    $stmt->execute([$orderId, (int)$user['id'], (int)$user['id']]);
    $report = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$report) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Звіт не знайдено']);
        exit;
    }

    $stmt = $db->prepare("
        SELECT 
            category,
            title,
            condition_status,
            comment
        FROM inspection_checklist_items
        WHERE report_id = ?
        ORDER BY id ASC
    ");

    $stmt->execute([(int)$report['id']]);
    $items = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $report['items'] = $items;

    echo json_encode([
        'ok' => true,
        'data' => $report
    ]);

} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => 'Помилка сервера: ' . $e->getMessage()
    ]);
}