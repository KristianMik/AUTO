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

    if (!is_array($checklist)) {
        $checklist = [];
    }

    $stmt = $db->prepare("
        SELECT 
            r.id AS report_id,
            o.id AS order_id,
            o.inspector_id,
            o.status
        FROM inspection_reports r
        JOIN inspection_orders o ON o.id = r.order_id
        WHERE o.id = ?
          AND o.inspector_id = ?
        LIMIT 1
    ");

    $stmt->execute([$orderId, (int)$user['id']]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$row) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Звіт не знайдено або немає доступу']);
        exit;
    }

    if ($row['status'] !== 'completed') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Редагувати можна тільки завершений звіт']);
        exit;
    }

    $reportId = (int)$row['report_id'];

    $db->beginTransaction();

    $stmt = $db->prepare("
        UPDATE inspection_reports
        SET overall_condition = ?,
            final_comment = ?,
            updated_at = NOW()
        WHERE id = ?
    ");

    $stmt->execute([
        $overallCondition,
        $finalComment,
        $reportId
    ]);

    $stmt = $db->prepare("
        DELETE FROM inspection_checklist_items
        WHERE report_id = ?
    ");
    $stmt->execute([$reportId]);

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

    $log = $db->prepare("
        INSERT INTO inspection_order_status_logs
        (order_id, changed_by_user_id, old_status, new_status, comment)
        VALUES (?, ?, 'completed', 'completed', ?)
    ");

    $log->execute([
        $orderId,
        (int)$user['id'],
        'Інспектор відредагував звіт перевірки'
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