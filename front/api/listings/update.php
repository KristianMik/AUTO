<?php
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

$MAX_FILES = 10;
$MAX_SIZE  = 6 * 1024 * 1024; 

function collectUploads(): array {
    $out = [];
    if (!empty($_FILES['images']) && is_array($_FILES['images']['name'])) {
        $N = count($_FILES['images']['name']);
        for ($i = 0; $i < $N; $i++) {
            $err = (int)($_FILES['images']['error'][$i] ?? UPLOAD_ERR_NO_FILE);
            if ($err === UPLOAD_ERR_NO_FILE) continue;
            $out[] = [
                'name'  => $_FILES['images']['name'][$i] ?? '',
                'type'  => $_FILES['images']['type'][$i] ?? '',
                'tmp'   => $_FILES['images']['tmp_name'][$i] ?? '',
                'size'  => (int)($_FILES['images']['size'][$i] ?? 0),
                'error' => $err,
            ];
        }
    }
    return $out;
}

$ct = $_SERVER['CONTENT_TYPE'] ?? '';

if (stripos($ct, 'application/json') !== false) {
    $raw = file_get_contents('php://input');
    $payload = json_decode($raw, true);
} else {
    $payload = $_POST;
}

if (!is_array($payload)) {
    http_response_code(400);
    echo json_encode(['ok'=>false, 'error'=>'Невірний формат даних'], JSON_UNESCAPED_UNICODE);
    exit;
}

$id = 0;
if (isset($payload['id'])) {
    $id = (int)$payload['id'];
} elseif (isset($_GET['id'])) {
    $id = (int)$_GET['id'];
}

if ($id <= 0) {
    http_response_code(400);
    echo json_encode(['ok'=>false, 'error'=>'Некоректний id оголошення'], JSON_UNESCAPED_UNICODE);
    exit;
}

$stmt = $pdo->prepare('SELECT id, user_id, image FROM listings WHERE id = :id LIMIT 1');
$stmt->execute([':id' => $id]);
$row = $stmt->fetch(PDO::FETCH_ASSOC);

if(!$row){
    http_response_code(404);
    echo json_encode(['ok'=>false, 'error'=>'Оголошення не знайдено'], JSON_UNESCAPED_UNICODE);
    exit;
}

if((int)$row['user_id'] !== $uid){
    http_response_code(403);
    echo json_encode(['ok'=>false, 'error'=>'У вас немає прав на редагування цього оголошення'], JSON_UNESCAPED_UNICODE);
    exit;
}

$currentCover = $row['image'] ?? null;

$allowed = [
    'title', 'description',
    'make', 'model', 'year',
    'price_usd', 'city', 'mileage_km',
    'body', 'fuel', 'drive', 'transmission',
    'vin', 'vin_public', 'euro_class',
    'color_ext', 'color_int',
    'seats', 'doors',
    'consumption_city', 'consumption_highway', 'consumption_mixed',
    'engine_capacity_cc', 'engine_power_hp', 'engine_power_kw',
    'inspection_valid', 'insurance_valid',
    'owners_count', 'keys_count',
    'seller_type',
    'contact_phone', 'contact_email',
    'contact_telegram', 'contact_viber', 'contact_whatsapp',
    'contact_hours',

    'wheel_size', 'tire_season', 'tire_year', 'tire_condition',
    'customs_cleared', 'first_reg_ua', 'service_book',
    'service_history', 'accident_notes',
    'price_negotiable', 'trade_in_possible', 'financing_possible',
    'lat', 'lng',
    'region', 'district',
];

$set    = [];
$params = [':id' => $id];

foreach ($allowed as $field) {
    if (array_key_exists($field, $payload)) {
        $set[] = "`$field` = :$field";
        $params[":$field"] = $payload[$field];
    }
}

$hasFeaturesPost = isset($_POST['features']) && is_array($_POST['features']);

$uploads = collectUploads();
$hasUploads = !empty($uploads);

if ($hasUploads && count($uploads) > $MAX_FILES) {
    http_response_code(400);
    echo json_encode(['ok'=>false, 'error'=>"Забагато файлів, максимум $MAX_FILES"], JSON_UNESCAPED_UNICODE);
    exit;
}

if (!$set && !$hasFeaturesPost && !$hasUploads) {
    echo json_encode(['ok'=>false, 'error'=>'Немає полів для оновлення'], JSON_UNESCAPED_UNICODE);
    exit;
}

$pdo->beginTransaction();

try {

    if ($set) {
        $sql = 'UPDATE listings SET '.implode(', ', $set).' WHERE id = :id';
        $st  = $pdo->prepare($sql);
        $st->execute($params);
    }

    $colsExisting = [];
    foreach ($pdo->query("DESCRIBE listings") as $r) {
        $colsExisting[] = $r['Field'];
    }

    if ($hasFeaturesPost && in_array('features_json', $colsExisting, true)) {
        $features = array_values(array_unique($_POST['features']));
        $featuresJson = $features ? json_encode($features, JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES) : null;

        $stmtF = $pdo->prepare("UPDATE listings SET features_json = :fj WHERE id = :id");
        $stmtF->execute([
            ':fj' => $featuresJson,
            ':id' => $id,
        ]);
    }

    if ($hasUploads) {
        $webRoot = realpath(dirname(__DIR__, 2)); 
        if ($webRoot === false) {
            throw new RuntimeException('Не знайдено web root');
        }
        $dir = $webRoot . '/uploads/listings';
        if (!is_dir($dir) && !mkdir($dir, 0777, true) && !is_dir($dir)) {
            throw new RuntimeException('Не вдалося створити папку uploads/listings');
        }

        $stmtMax = $pdo->prepare("SELECT COALESCE(MAX(sort_order), -1) AS max_sort FROM listing_images WHERE listing_id = :lid");
        $stmtMax->execute([':lid' => $id]);
        $maxSort = (int)$stmtMax->fetchColumn();
        $sort    = $maxSort + 1;

        $imageCover = $currentCover;
        $stmtImg = $pdo->prepare("INSERT INTO listing_images(listing_id,url,sort_order) VALUES(:lid,:url,:sort)");

        foreach ($uploads as $uFile) {
            if ($uFile['error'] !== UPLOAD_ERR_OK) {
                throw new RuntimeException('Помилка файлу: код '.$uFile['error']);
            }
            if ($uFile['size'] > $MAX_SIZE) {
                throw new RuntimeException('Зображення > 6MB');
            }
            if (!is_uploaded_file($uFile['tmp'])) {
                throw new RuntimeException('Некоректний тимчасовий файл');
            }

            $info = @getimagesize($uFile['tmp']);
            if (!$info) {
                throw new RuntimeException('Файл не є зображенням');
            }
            $type   = $info[2];
            $extMap = [
                IMAGETYPE_JPEG => 'jpg',
                IMAGETYPE_PNG  => 'png',
                IMAGETYPE_WEBP => 'webp'
            ];
            if (!isset($extMap[$type])) {
                throw new RuntimeException('Дозволено JPG/PNG/WebP');
            }

            $ext  = $extMap[$type];
            $name = 'lst_'.date('Ymd_His').'_'.$id.'_'.bin2hex(random_bytes(4)).'.'.$ext;
            $dest = $dir . '/' . $name;

            if (!move_uploaded_file($uFile['tmp'], $dest)) {
                throw new RuntimeException('Не вдалося зберегти файл');
            }
            @chmod($dest, 0644);


            $appBase = rtrim(dirname(dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/'))), '/');
            if ($appBase === '/' || $appBase === '\\') {
                $appBase = '';
            }
            $url = $appBase . '/uploads/listings/' . $name;


            $stmtImg->execute([
                ':lid'  => $id,
                ':url'  => $url,
                ':sort' => $sort++,
            ]);

            if ($imageCover === null || $imageCover === '') {
                $imageCover = $url;
            }
        }

        if ($imageCover !== $currentCover && $imageCover !== null && $imageCover !== '') {
            $pdo->prepare("UPDATE listings SET image = :img WHERE id = :id")
                ->execute([':img' => $imageCover, ':id' => $id]);
        }
    }

    $pdo->commit();

    $stmt = $pdo->prepare('SELECT * FROM listings WHERE id = :id');
    $stmt->execute([':id' => $id]);
    $item = $stmt->fetch(PDO::FETCH_ASSOC);

    echo json_encode(['ok' => true, 'item' => $item], JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);

} catch (Throwable $e) {
    $pdo->rollBack();
    throw $e;
}
