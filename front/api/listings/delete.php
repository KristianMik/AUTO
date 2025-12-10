<?php
// front/api/listings/delete.php
declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');

require_once __DIR__ . '/../_bootstrap.php';

set_error_handler(function($no,$str,$file,$line){
    throw new ErrorException($str, 0, $no, $file, $line);
});
set_exception_handler(function($e){
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => $e->getMessage()], JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
    exit;
});

$pdo = db();

// поточний користувач
$u = function_exists('current_user') ? current_user() : null;
if(!$u && !empty($_SESSION['user_id'])){
    $u = ['id' => (int)$_SESSION['user_id']];
}
if(!$u){
    http_response_code(401);
    echo json_encode(['ok'=>false, 'error'=>'Потрібна авторизація'], JSON_UNESCAPED_UNICODE);
    exit;
}
$uid = (int)$u['id'];

// читаємо JSON { "id": 123 }
$raw = file_get_contents('php://input');
$payload = json_decode($raw, true);
$id = isset($payload['id']) ? (int)$payload['id'] : 0;

if($id <= 0){
    http_response_code(400);
    echo json_encode(['ok'=>false, 'error'=>'Некоректний id оголошення'], JSON_UNESCAPED_UNICODE);
    exit;
}

// перевіряємо, що оголошення існує і належить користувачу
$stmt = $pdo->prepare('SELECT id, user_id FROM listings WHERE id = :id LIMIT 1');
$stmt->execute([':id' => $id]);
$row = $stmt->fetch(PDO::FETCH_ASSOC);

if(!$row){
    http_response_code(404);
    echo json_encode(['ok'=>false, 'error'=>'Оголошення не знайдено'], JSON_UNESCAPED_UNICODE);
    exit;
}

if((int)$row['user_id'] !== $uid){
    http_response_code(403);
    echo json_encode(['ok'=>false, 'error'=>'У вас немає прав на видалення цього оголошення'], JSON_UNESCAPED_UNICODE);
    exit;
}

// видаляємо (якщо є повʼязані таблиці, можна додати каскад)
$pdo->beginTransaction();
try {
    // приклад: якщо є таблиця із фото, видаляємо спочатку їх
    // $pdo->prepare('DELETE FROM listing_images WHERE listing_id = :id')->execute([':id'=>$id]);

    $pdo->prepare('DELETE FROM listings WHERE id = :id')->execute([':id' => $id]);
    $pdo->commit();

    echo json_encode(['ok'=>true], JSON_UNESCAPED_UNICODE);
} catch(Throwable $e){
    $pdo->rollBack();
    throw $e;
}
