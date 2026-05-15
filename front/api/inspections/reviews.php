<?php
declare(strict_types=1);

require_once __DIR__ . '/../_bootstrap.php';

header('Content-Type: application/json; charset=utf-8');

try {
    $db = db();

    $inspectorId = (int)($_GET['inspector_id'] ?? 0);

    if ($inspectorId <= 0) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Некоректний inspector_id']);
        exit;
    }

    $stmt = $db->prepare("
        SELECT 
            r.id,
            r.rating,
            r.comment,
            r.created_at,
            u.name AS client_name
        FROM inspector_reviews r
        LEFT JOIN users u ON u.id = r.client_id
        WHERE r.inspector_id = ?
        ORDER BY r.created_at DESC
    ");

    $stmt->execute([$inspectorId]);

    echo json_encode([
        'ok' => true,
        'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)
    ]);

} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => 'Помилка сервера: ' . $e->getMessage()
    ]);
}