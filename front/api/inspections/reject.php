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
    $reason = trim($_POST['reason'] ?? '');

    if ($id <= 0) {
        echo json_encode(['ok' => false, 'error' => 'Некоректний id']);
        exit;
    }

    $stmt = $db->prepare("
        SELECT id, status
        FROM inspection_orders
        WHERE id = ? AND inspector_id = ?
    ");
    $stmt->execute([$id, $user['id']]);
    $order = $stmt->fetch();

    if (!$order) {
        echo json_encode(['ok' => false, 'error' => 'Замовлення не знайдено']);
        exit;
    }

    $db->prepare("
        UPDATE inspection_orders
        SET status = 'rejected',
            rejection_reason = ?
        WHERE id = ?
    ")->execute([$reason, $id]);

    echo json_encode(['ok' => true]);

} catch (Throwable $e) {
    echo json_encode(['ok' => false, 'error' => $e->getMessage()]);
}