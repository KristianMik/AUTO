<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');
require_once __DIR__ . '/../_bootstrap.php';

set_error_handler(function($no,$str,$file,$line){ throw new ErrorException($str, 0, $no, $file, $line); });
set_exception_handler(function($e){
  http_response_code(500);
  echo json_encode(['error'=>$e->getMessage()], JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
  exit;
});

$pdo = db();
$u = function_exists('current_user') ? current_user() : null;
if(!$u && !empty($_SESSION['user_id'])) $u = ['id'=>(int)$_SESSION['user_id']];
if(!$u){ http_response_code(401); echo json_encode(['error'=>'Потрібна авторизація'], JSON_UNESCAPED_UNICODE); exit; }
$uid = (int)$u['id'];

// ---------- helpers ----------
function strf(string $key, int $min=0, int $max=255): array {
  $v = isset($_POST[$key]) ? trim((string)$_POST[$key]) : '';
  if($min && mb_strlen($v)<$min) return [null,"Поле $key закоротке"];
  if($max && mb_strlen($v)>$max) $v = mb_substr($v,0,$max);
  return [$v,null];
}
function intf(string $key, ?int $min=null, ?int $max=null, bool $required=false): array {
  if(!isset($_POST[$key])) {
    return $required ? [null,"Поле $key обовʼязкове"] : [null,null];
  }
  $raw = (string)$_POST[$key];
  // прибираємо пробіли, NBSP, тонкий NBSP, тисячні розділювачі
  $raw = str_replace(["\xC2\xA0",' ', "\xE2\x80\xAF"], '', $raw);
  // якщо прилетіла кома/крапка — усе після неї відкидаємо (ціле поле)
  $raw = preg_replace('/[.,].*$/', '', $raw);
  $raw = trim($raw);
  if($raw === '') return $required ? [null,"Поле $key обовʼязкове"] : [null,null];
  if(!preg_match('/^-?\d+$/', $raw)) return [null,"Поле $key має бути цілим числом"];
  $n = (int)$raw;
  if($min!==null && $n<$min) return [null,"Поле $key менше $min"];
  if($max!==null && $n>$max) return [null,"Поле $key більше $max"];
  return [$n,null];
}
function boolf(string $key): int {
  if(!isset($_POST[$key])) return 0;
  return in_array($_POST[$key], ['1',1,true,'true','on','yes'], true) ? 1 : 0;
}
function floatf(string $key): ?float {
  if(!isset($_POST[$key]) || $_POST[$key]==='') return null;
  if(!is_numeric($_POST[$key])) return null;
  return (float)$_POST[$key];
}
function datef(string $key): ?string {
  if(empty($_POST[$key])) return null;
  $v = trim((string)$_POST[$key]);
  return preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) ? $v : null;
}
function slugify(string $s): string {
  $s = mb_strtolower($s, 'UTF-8');
  $s = preg_replace('/[^\p{L}\p{Nd}]+/u', '-', $s);
  $s = trim($s, '-');
  return $s ?: 'listing';
}
// -----------------------------

list($title,$e)=strf('title',3,120); if($e){ http_response_code(400); echo json_encode(['error'=>$e]); exit; }
list($make)  =strf('make',0,60);
list($model) =strf('model',0,80);
list($body)  =strf('body',0,40);
list($fuel)  =strf('fuel',0,30);
list($drive) =strf('drive',0,30);
list($trans) =strf('transmission',0,30);
$yearNow=(int)date('Y')+1;
list($year,$e)=intf('year',1990,$yearNow,true); if($e){ http_response_code(400); echo json_encode(['error'=>$e]); exit; }
list($mileage)=intf('mileage_km',0,1_000_000,false);
list($price,$e)=intf('price_usd',1,10_000_000,true); if($e){ http_response_code(400); echo json_encode(['error'=>$e]); exit; }
list($city)  =strf('city',0,120);
list($desc)  =strf('description',0,5000);

// фото
$MAX_FILES = 10;
$MAX_SIZE  = 6*1024*1024;

function collectUploads(): array {
  $out = [];
  if(!empty($_FILES['images']) && is_array($_FILES['images']['name'])){
    $N = count($_FILES['images']['name']);
    for($i=0;$i<$N;$i++){
      $err = (int)($_FILES['images']['error'][$i] ?? UPLOAD_ERR_NO_FILE);
      if($err === UPLOAD_ERR_NO_FILE) continue;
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

$uploads = collectUploads();
if(count($uploads) > $MAX_FILES){
  http_response_code(400);
  echo json_encode(['error'=>"Забагато файлів, максимум $MAX_FILES"]); exit;
}

$webRoot = realpath(dirname(__DIR__, 2)); 
if ($webRoot === false) { throw new RuntimeException('Не знайдено web root'); }
$dir = $webRoot . '/uploads/listings';
if(!is_dir($dir) && !mkdir($dir,0777,true) && !is_dir($dir)){
  throw new RuntimeException('Не вдалося створити папку uploads/listings');
}


$data = [
  'user_id'       => $uid,
  'title'         => $title,
  'make'          => $make ?: null,
  'model'         => $model ?: null,
  'body'          => $body ?: null,
  'fuel'          => $fuel ?: null,
  'drive'         => $drive ?: null,
  'transmission'  => $trans ?: null,
  'year'          => $year,
  'mileage_km'    => $mileage,
  'price_usd'     => $price,
  'city'          => $city ?: null,
  'description'   => $desc ?: null,
  'image'         => null,
];

// === розширені поля — мапа "input → column"
$map = [
  'region'            => 'region',
  'district'          => 'district',
  'vin'               => 'vin',
  'vin_public'        => 'vin_public',        // bool
  'euro_class'        => 'euro_class',
  'engine_capacity_cc'=> 'engine_capacity_cc',// int
  'engine_power_hp'   => 'engine_power_hp',   // int
  'engine_power_kw'   => 'engine_power_kw',   // int
  'consumption_city'  => 'consumption_city',  // float
  'consumption_highway'=> 'consumption_highway',// float
  'consumption_mixed' => 'consumption_mixed', // float
  'wheel_size'        => 'wheel_size',
  'tire_season'       => 'tire_season',
  'tire_year'         => 'tire_year',         // int
  'tire_condition'    => 'tire_condition',
  'color_ext'         => 'color_ext',
  'color_int'         => 'color_int',
  'seats'             => 'seats',             // int
  'doors'             => 'doors',             // int

  'customs_cleared'   => 'customs_cleared',   // bool
  'first_reg_ua'      => 'first_reg_ua',      // bool
  'inspection_valid'  => 'inspection_valid',  // date
  'insurance_valid'   => 'insurance_valid',   // date
  'owners_count'      => 'owners_count',      // int
  'keys_count'        => 'keys_count',        // int
  'service_book'      => 'service_book',      // bool
  'service_history'   => 'service_history',
  'accident_notes'    => 'accident_notes',

  'features'          => 'features_json',     // JSON (масив чекбоксів)
  'seller_type'       => 'seller_type',
  'contact_phone'     => 'contact_phone',
  'contact_email'     => 'contact_email',
  'contact_telegram'  => 'contact_telegram',
  'contact_viber'     => 'contact_viber',
  'contact_whatsapp'  => 'contact_whatsapp',
  // ...
  'contact_hours'     => 'contact_hours',
  'price_negotiable'  => 'price_negotiable',  // bool
  'trade_in_possible' => 'trade_in_possible', // bool
  'financing_possible'=> 'financing_possible',// bool

  // координати з форми
  'lat'               => 'lat',               // float
  'lng'               => 'lng',               // float

  // імпортні/системні поля:
  'source_url'        => 'source_url',
  'source_id'         => 'source_id',
  // ...

  'detail'            => 'detail',
  'json'              => 'json',
  'slug'              => 'slug',
];

$boolKeys  = ['vin_public','customs_cleared','first_reg_ua','service_book','price_negotiable','trade_in_possible','financing_possible'];
$intKeys   = ['engine_capacity_cc','engine_power_hp','engine_power_kw','seats','doors','owners_count','keys_count','tire_year'];
$floatKeys = ['consumption_city','consumption_highway','consumption_mixed','lat','lng'];
$dateKeys  = ['inspection_valid','insurance_valid'];

// фактичні колонки таблиці
$colsExisting = [];
foreach($pdo->query("DESCRIBE listings") as $row){ $colsExisting[] = $row['Field']; }

foreach($map as $input => $column){
  if(!in_array($column, $colsExisting, true)) continue;

  if($input === 'features'){
    $arr = isset($_POST['features']) && is_array($_POST['features']) ? array_values(array_unique($_POST['features'])) : [];
    $data[$column] = $arr ? json_encode($arr, JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES) : null;
    continue;
  }
  if($input === 'json'){
    $raw = isset($_POST['json']) ? trim((string)$_POST['json']) : '';
    if($raw === '') { $data[$column] = null; }
    else {
      $decoded = json_decode($raw, true);
      if(json_last_error() !== JSON_ERROR_NONE){
        http_response_code(400);
        echo json_encode(['error'=>'Поле json має бути валідним JSON'], JSON_UNESCAPED_UNICODE);
        exit;
      }
      $data[$column] = json_encode($decoded, JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
    }
    continue;
  }
  if($input === 'slug'){
    $v = isset($_POST['slug']) ? trim((string)$_POST['slug']) : '';
    $data[$column] = $v !== '' ? slugify($v) : null;
    continue;
  }
  if(in_array($input, $boolKeys, true))   { $data[$column] = boolf($input); continue; }
  if(in_array($input, $intKeys, true))    { $data[$column] = (isset($_POST[$input]) && $_POST[$input] !== '') ? (int)$_POST[$input] : null; continue; }
  if(in_array($input, $floatKeys, true))  { $data[$column] = floatf($input); continue; }
  if(in_array($input, $dateKeys, true))   { $data[$column] = datef($input); continue; }

  $v = isset($_POST[$input]) ? trim((string)$_POST[$input]) : '';
  $data[$column] = ($v === '') ? null : $v;
}

$pdo->beginTransaction();
try{
  // INSERT
  $cols = array_keys($data);
  $ph   = array_map(fn($k)=>':'.$k, $cols);
  $sql  = 'INSERT INTO listings ('.implode(',', $cols).') VALUES ('.implode(',', $ph).')';
  $stmt = $pdo->prepare($sql);
  $stmt->execute($data);

  $listingId = (int)$pdo->lastInsertId();

  // slug -> якщо порожній — генеруємо унікальний
  if(in_array('slug', $colsExisting, true) && empty($data['slug'])){
    $base = $title ?: trim($make.' '.$model.' '.$year);
    $slug = slugify($base);
    $slugUnique = $slug; $i = 2;
    $chk = $pdo->prepare("SELECT 1 FROM listings WHERE slug = ? LIMIT 1");
    while(true){
      $chk->execute([$slugUnique]);
      if(!$chk->fetchColumn()) break;
      $slugUnique = $slug.'-'.$i++;
    }
    $pdo->prepare("UPDATE listings SET slug=? WHERE id=?")->execute([$slugUnique, $listingId]);
  }

  // фото
  $sort = 0; $imageCover = null;
  $stmtImg = $pdo->prepare("INSERT INTO listing_images(listing_id,url,sort_order) VALUES(:lid,:url,:sort)");

  foreach($uploads as $uFile){
    if($uFile['error'] !== UPLOAD_ERR_OK)   throw new RuntimeException('Помилка файлу: код '.$uFile['error']);
    if($uFile['size'] > $MAX_SIZE)          throw new RuntimeException('Зображення > 6MB');
    if(!is_uploaded_file($uFile['tmp']))    throw new RuntimeException('Некоректний тимчасовий файл');

    $info = @getimagesize($uFile['tmp']);
    if(!$info)                               throw new RuntimeException('Файл не є зображенням');
    $type = $info[2];
    $extMap = [IMAGETYPE_JPEG=>'jpg', IMAGETYPE_PNG=>'png', IMAGETYPE_WEBP=>'webp'];
    if(!isset($extMap[$type]))               throw new RuntimeException('Дозволено JPG/PNG/WebP');

    $ext  = $extMap[$type];
    $name = 'lst_'.date('Ymd_His').'_'.$listingId.'_'.bin2hex(random_bytes(4)).'.'.$ext;
    $dest = $dir . '/' . $name;
    if(!move_uploaded_file($uFile['tmp'], $dest)) throw new RuntimeException('Не вдалося зберегти файл');
    @chmod($dest, 0644);

    // База застосунку (без /api)
    $appBase = rtrim(dirname(dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/'))), '/'); // "/practic" або ""
    if ($appBase === '/' || $appBase === '\\') $appBase = '';
    $url = $appBase . '/uploads/listings/' . $name; // root-relative

    if($imageCover === null) $imageCover = $url;
    $stmtImg->execute(['lid'=>$listingId, 'url'=>$url, 'sort'=>$sort++]);
  }

  if($imageCover !== null){
    $pdo->prepare("UPDATE listings SET image=:img WHERE id=:id")->execute(['img'=>$imageCover,'id'=>$listingId]);
  }

  $pdo->commit();
  echo json_encode(['ok'=>true,'id'=>$listingId,'url'=>"listing-view.html?id=$listingId"], JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
}catch(Throwable $e){
  $pdo->rollBack();
  throw $e;
}
