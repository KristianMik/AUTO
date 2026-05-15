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

    $listingId = (int)($data['listing_id'] ?? 0);
    $inspectorId = (int)($data['inspector_id'] ?? 0);
    $packageId = (int)($data['package_id'] ?? 0);
    $carCity = trim((string)($data['car_city'] ?? ''));
    $date = trim((string)($data['date'] ?? ''));
    $time = trim((string)($data['time'] ?? ''));
    $comment = trim((string)($data['comment'] ?? ''));

    if ($listingId <= 0 || $inspectorId <= 0 || $packageId <= 0 || $carCity === '' || $date === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Заповніть всі обовʼязкові поля']);
        exit;
    }

    try {
        $dateTimeString = $date . ' ' . ($time !== '' ? $time : '00:00:00');
        $selectedDateTime = new DateTime($dateTimeString);
        $now = new DateTime();

        if ($selectedDateTime < $now) {
            http_response_code(400);
            echo json_encode(['ok' => false, 'error' => 'Не можна вибрати дату або час, який вже пройшов']);
            exit;
        }
    } catch (Throwable $e) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Некоректна дата або час']);
        exit;
    }

    $db->beginTransaction();

    $stmt = $db->prepare("
        SELECT id, balance_uah
        FROM users
        WHERE id = ?
        FOR UPDATE
    ");
    $stmt->execute([(int)$user['id']]);
    $client = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$client) {
        $db->rollBack();
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Користувача не знайдено']);
        exit;
    }

    $stmt = $db->prepare("
        SELECT id, name, price_uah
        FROM inspection_packages
        WHERE id = ?
          AND is_active = 1
        LIMIT 1
    ");
    $stmt->execute([$packageId]);
    $package = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$package) {
        $db->rollBack();
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Пакет не знайдено або він неактивний']);
        exit;
    }

    $price = (float)$package['price_uah'];
    $balance = (float)$client['balance_uah'];

    if ($balance < $price) {
        $db->rollBack();

        http_response_code(400);
        echo json_encode([
            'ok' => false,
            'error' => 'Недостатньо коштів на балансі',
            'balance_uah' => $balance,
            'required_uah' => $price
        ]);
        exit;
    }

    $stmt = $db->prepare("
        SELECT u.id
        FROM users u
        JOIN inspector_profiles ip ON ip.user_id = u.id
        WHERE u.id = ?
          AND u.role = 'inspector'
          AND ip.is_available = 1
          AND ip.is_verified = 1
        LIMIT 1
    ");
    $stmt->execute([$inspectorId]);
    $inspector = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$inspector) {
        $db->rollBack();
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Інспектор недоступний']);
        exit;
    }

    $stmt = $db->prepare("
        UPDATE users
        SET balance_uah = balance_uah - ?
        WHERE id = ?
    ");
    $stmt->execute([$price, (int)$user['id']]);

    $stmt = $db->prepare("
        INSERT INTO inspection_orders
        (
            listing_id,
            client_id,
            inspector_id,
            package_id,
            car_city,
            preferred_date,
            preferred_time,
            client_comment,
            status,
            total_price_uah
        )
        VALUES
        (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    ");

    $stmt->execute([
        $listingId,
        (int)$user['id'],
        $inspectorId,
        $packageId,
        $carCity,
        $date,
        $time !== '' ? $time : null,
        $comment,
        $price
    ]);

    $orderId = (int)$db->lastInsertId();

    $trx = $db->prepare("
        INSERT INTO balance_transactions
        (user_id, amount, reason, meta, created_at)
        VALUES (?, ?, ?, ?, NOW())
    ");

    $trx->execute([
        (int)$user['id'],
        -$price,
        'inspection_order',
        json_encode([
            'order_id' => $orderId,
            'listing_id' => $listingId,
            'inspector_id' => $inspectorId,
            'package_id' => $packageId,
            'package_name' => $package['name'],
            'package_price' => $price,
            'car_city' => $carCity
        ], JSON_UNESCAPED_UNICODE)
    ]);

    $log = $db->prepare("
        INSERT INTO inspection_order_status_logs
        (order_id, changed_by_user_id, old_status, new_status, comment)
        VALUES (?, ?, NULL, 'pending', ?)
    ");

    $log->execute([
        $orderId,
        (int)$user['id'],
        'Клієнт створив замовлення перевірки. Списано з балансу: ' . number_format($price, 2, '.', '') . ' грн'
    ]);

    $db->commit();

    echo json_encode([
        'ok' => true,
        'order_id' => $orderId,
        'charged_uah' => $price,
        'balance_left_uah' => $balance - $price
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