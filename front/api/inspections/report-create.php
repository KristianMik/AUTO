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

    if (!is_array($data)) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Некоректні дані']);
        exit;
    }

    $orderId = (int)($data['order_id'] ?? 0);
    $overallCondition = trim((string)($data['overall_condition'] ?? 'normal'));
    $finalComment = trim((string)($data['final_comment'] ?? ''));
    $checklist = $data['checklist'] ?? [];

    if ($orderId <= 0) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Некоректний order_id']);
        exit;
    }

    if (!in_array($overallCondition, ['good', 'normal', 'bad'], true)) {
        $overallCondition = 'normal';
    }

    $stmt = $db->prepare("
        SELECT id, status
        FROM inspection_orders
        WHERE id = ?
          AND inspector_id = ?
        LIMIT 1
    ");
    $stmt->execute([$orderId, (int)$user['id']]);
    $order = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$order) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Замовлення не знайдено']);
        exit;
    }

    if ($order['status'] !== 'in_progress') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Звіт можна створити тільки під час перевірки']);
        exit;
    }

    $db->beginTransaction();

    $stmt = $db->prepare("
        INSERT INTO inspection_reports
        (order_id, overall_condition, final_comment)
        VALUES (?, ?, ?)
    ");
    $stmt->execute([$orderId, $overallCondition, $finalComment]);

    $reportId = (int)$db->lastInsertId();

    $itemStmt = $db->prepare("
        INSERT INTO inspection_checklist_items
        (report_id, category, title, condition_status, comment)
        VALUES (?, ?, ?, ?, ?)
    ");

    foreach ($checklist as $item) {
        $category = trim((string)($item['category'] ?? ''));
        $title = trim((string)($item['title'] ?? ''));
        $condition = trim((string)($item['condition_status'] ?? 'not_checked'));
        $comment = trim((string)($item['comment'] ?? ''));

        if ($category === '' || $title === '') {
            continue;
        }

        if (!in_array($condition, ['good', 'normal', 'bad', 'not_checked'], true)) {
            $condition = 'not_checked';
        }

        $itemStmt->execute([
            $reportId,
            $category,
            $title,
            $condition,
            $comment
        ]);
    }

    $stmt = $db->prepare("
        UPDATE inspection_orders
        SET status = 'completed',
            completed_at = NOW()
        WHERE id = ?
    ");
    $stmt->execute([$orderId]);

    $stmt = $db->prepare("
    UPDATE inspector_profiles
    SET completed_orders = completed_orders + 1
    WHERE user_id = ?
");
$stmt->execute([(int)$user['id']]);

    $log = $db->prepare("
        INSERT INTO inspection_order_status_logs
        (order_id, changed_by_user_id, old_status, new_status, comment)
        VALUES (?, ?, 'in_progress', 'completed', ?)
    ");
    $log->execute([
        $orderId,
        (int)$user['id'],
        'Інспектор створив звіт перевірки'
    ]);

    $db->commit();

    echo json_encode([
        'ok' => true,
        'report_id' => $reportId
    ]);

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