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

    $id = (int)($_POST['id'] ?? 0);

    if ($id <= 0) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Некоректний id замовлення']);
        exit;
    }

    $stmt = $db->prepare("
        SELECT id, status
        FROM inspection_orders
        WHERE id = ?
          AND inspector_id = ?
        LIMIT 1
    ");
    $stmt->execute([$id, (int)$user['id']]);
    $order = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$order) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Замовлення не знайдено']);
        exit;
    }

    if ($order['status'] !== 'pending') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Це замовлення вже не можна прийняти']);
        exit;
    }

    $stmt = $db->prepare("
        UPDATE inspection_orders
        SET status = 'assigned',
            assigned_at = NOW()
        WHERE id = ?
          AND inspector_id = ?
    ");
    $stmt->execute([$id, (int)$user['id']]);

    $log = $db->prepare("
        INSERT INTO inspection_order_status_logs
        (order_id, changed_by_user_id, old_status, new_status, comment)
        VALUES (?, ?, 'pending', 'assigned', ?)
    ");
    $log->execute([
        $id,
        (int)$user['id'],
        'Інспектор прийняв замовлення'
    ]);

    echo json_encode(['ok' => true]);

} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => 'Помилка сервера: ' . $e->getMessage()
    ]);
}