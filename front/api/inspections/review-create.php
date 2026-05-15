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

    $data = json_decode(file_get_contents('php://input'), true);

    $orderId = (int)($data['order_id'] ?? 0);
    $rating = (int)($data['rating'] ?? 0);
    $comment = trim((string)($data['comment'] ?? ''));

    if ($orderId <= 0) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Некоректне замовлення']);
        exit;
    }

    if ($rating < 1 || $rating > 5) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Оцінка має бути від 1 до 5']);
        exit;
    }

    $stmt = $db->prepare("
        SELECT id, client_id, inspector_id, status
        FROM inspection_orders
        WHERE id = ?
          AND client_id = ?
        LIMIT 1
    ");
    $stmt->execute([$orderId, (int)$user['id']]);
    $order = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$order) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Замовлення не знайдено']);
        exit;
    }

    if ($order['status'] !== 'completed') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Відгук можна залишити тільки після завершення перевірки']);
        exit;
    }

    $db->beginTransaction();

    $stmt = $db->prepare("
        INSERT INTO inspector_reviews
        (order_id, inspector_id, client_id, rating, comment)
        VALUES (?, ?, ?, ?, ?)
    ");

    $stmt->execute([
        $orderId,
        (int)$order['inspector_id'],
        (int)$user['id'],
        $rating,
        $comment
    ]);

    $stmt = $db->prepare("
        UPDATE inspector_profiles ip
        SET 
            ip.rating = (
                SELECT ROUND(AVG(r.rating), 2)
                FROM inspector_reviews r
                WHERE r.inspector_id = ip.user_id
            )
        WHERE ip.user_id = ?
    ");
    $stmt->execute([(int)$order['inspector_id']]);

    $db->commit();

    echo json_encode(['ok' => true]);

} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }

    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => 'Помилка сервера: ' . $e->getMessage()
    ]);
}