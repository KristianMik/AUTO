<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');

require_once __DIR__ . '/../_bootstrap.php';
require_once __DIR__ . '/../_config.php';

set_error_handler(function($no,$str,$file,$line){
  throw new ErrorException($str, 0, $no, $file, $line);
});
set_exception_handler(function($e){
  http_response_code(500);
  echo json_encode(['ok'=>false,'error'=>$e->getMessage()], JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
  exit;
});

$pdo = db();

$limit = (int)($_GET['limit'] ?? 12);
if ($limit < 1)  $limit = 1;
if ($limit > 30) $limit = 30;

$sql = "SELECT
          id, title, make, model, year, price_usd, mileage_km, city, image, fuel, transmission
        FROM listings
        WHERE is_featured = 1
          AND featured_until IS NOT NULL
          AND featured_until > NOW()
        ORDER BY featured_until DESC
        LIMIT ?";

$st = $pdo->prepare($sql);
$st->bindValue(1, $limit, PDO::PARAM_INT);
$st->execute();

echo json_encode([
  'ok' => true,
  'items' => $st->fetchAll(PDO::FETCH_ASSOC),
], JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);