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

function get(string $k, ?string $def=null): ?string {
  return isset($_GET[$k]) ? trim((string)$_GET[$k]) : $def;
}
function geti(?string $s, ?int $def=null): ?int {
  if($s===null || $s==='') return $def;
  $s = preg_replace('/[^\d-]/','', $s);
  if($s==='') return $def;
  return (int)$s;
}

$q            = get('q','');
$make         = get('make','');
$model        = get('model','');
$body         = get('body','');
$fuel         = get('fuel','');
$drive        = get('drive','');
$transmission = get('transmission','');
$city         = get('city','');
$region       = get('region','');

$year_min  = geti(get('year_min'));
$year_max  = geti(get('year_max'));
$price_min = geti(get('price_min'));
$price_max = geti(get('price_max'));

$sort   = get('sort','new');
$page   = max(1, geti(get('page','1')) ?? 1);
$limit  = min(50, max(1, geti(get('limit','24')) ?? 24));
$offset = ($page - 1) * $limit;

$with_total = (get('with_total','0') === '1');
$mine       = (get('mine','0') === '1');

// стовпці таблиці
$cols = [];
foreach($pdo->query("DESCRIBE listings") as $r){ $cols[] = $r['Field']; }
$hasCreatedAt = in_array('created_at', $cols, true);

// фільтри
$where = [];
$params = [];

if($q !== ''){
  $tokens = preg_split('/\s+/u', $q, -1, PREG_SPLIT_NO_EMPTY) ?: [];
  foreach($tokens as $t){
    $like = '%'.$t.'%';
    $where[] = "(title LIKE ? OR make LIKE ? OR model LIKE ? OR city LIKE ?)";
    array_push($params, $like, $like, $like, $like);
  }
}
if($make !== '')  { $where[] = "make = ?";  $params[] = $make; }
if($model !== '') { $where[] = "model = ?"; $params[] = $model; }
if($body !== '')  { $where[] = "body = ?";  $params[] = $body; }
if($fuel !== '')  { $where[] = "fuel = ?";  $params[] = $fuel; }
if($drive !== '') { $where[] = "drive = ?"; $params[] = $drive; }
if($transmission !== ''){ $where[] = "transmission = ?"; $params[] = $transmission; }
if($city !== '')  { $where[] = "city = ?";  $params[] = $city; }
if($region !== '' && in_array('region',$cols,true)){ $where[] = "region = ?"; $params[] = $region; }

if($year_min !== null){  $where[] = "year >= ?";       $params[] = $year_min; }
if($year_max !== null){  $where[] = "year <= ?";       $params[] = $year_max; }
if($price_min !== null){ $where[] = "price_usd >= ?";  $params[] = $price_min; }
if($price_max !== null){ $where[] = "price_usd <= ?";  $params[] = $price_max; }

// "мої" оголошення
if ($mine) {
  // очікуємо, що в listings є стовпець user_id
  $uid = $_SESSION['user_id'] ?? null;
  if (!$uid) { http_response_code(401); echo json_encode(['error'=>'Потрібен вхід'], JSON_UNESCAPED_UNICODE); exit; }
  $where[] = "user_id = ?";
  $params[] = (int)$uid;
}

$sqlWhere = $where ? ('WHERE '.implode(' AND ', $where)) : '';

// сортування
switch($sort){
  case 'price_asc':    $order = "price_usd ASC, id DESC"; break;
  case 'price_desc':   $order = "price_usd DESC, id DESC"; break;
  case 'year_asc':     $order = "year ASC, id DESC"; break;
  case 'year_desc':    $order = "year DESC, id DESC"; break;
  case 'mileage_asc':  $order = "mileage_km ASC, id DESC"; break;
  case 'mileage_desc': $order = "mileage_km DESC, id DESC"; break;
  case 'new':
  default:
    $order = $hasCreatedAt ? "created_at DESC" : "id DESC";
}

$fields = "id,title,make,model,year,mileage_km,price_usd,city,body,fuel,drive,transmission,image";

// total
$total = null;
if ($with_total) {
  $stmtCnt = $pdo->prepare("SELECT COUNT(*) FROM listings $sqlWhere");
  $stmtCnt->execute($params);
  $total = (int)$stmtCnt->fetchColumn();
}

// вибірка (limit+1 -> has_more)
$sql = "SELECT $fields FROM listings $sqlWhere ORDER BY $order LIMIT ".($limit+1)." OFFSET ".$offset;
$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

$has_more = false;
if(count($rows) > $limit){
  $has_more = true;
  array_pop($rows);
}

// абсолютні URL до зображень, якщо зберігаєш /uploads/...
function abs_url(string $u): string {
  $u = trim($u);
  if ($u === '') return $u;
  if (preg_match('~^https?://~i', $u)) return $u;
  $appBase = rtrim(dirname(dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/'))), '/');
  if ($appBase === '/' || $appBase === '\\') $appBase = '';
  if ($u[0] !== '/') $u = '/'.$u;
  if ($appBase && strpos($u, $appBase.'/') !== 0) $u = $appBase . $u;
  $proto = $_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ((!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http');
  $host  = $_SERVER['HTTP_HOST'] ?? 'localhost';
  return $proto.'://'.$host.$u;
}
foreach($rows as &$r){
  if(!empty($r['image'])) $r['image'] = abs_url((string)$r['image']);
}
unset($r);

echo json_encode([
  'ok'       => true,
  'page'     => $page,
  'limit'    => $limit,
  'has_more' => $has_more,
  'total'    => $total,        // нове!
  'items'    => $rows,
], JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
