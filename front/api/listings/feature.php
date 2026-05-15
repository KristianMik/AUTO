<?php
require __DIR__ . '/../_bootstrap.php';
require __DIR__ . '/../_config.php';

require_method('POST');

$u = current_user();
if (!$u) json_err('Потрібна авторизація', 401);

$uid = (int)$u['id'];

/**
 * Підтримка і JSON, і form-urlencoded
 */
$in = [];
$contentType = $_SERVER['CONTENT_TYPE'] ?? '';

if (stripos($contentType, 'application/json') !== false) {
  $in = read_json();
  if (!is_array($in)) $in = [];
} else {
  $in = $_POST;
}

$listingId = (int)($in['listing_id'] ?? $in['listingId'] ?? $in['id'] ?? 0);
if ($listingId <= 0) json_err('Некоректний listing_id', 400);

$price = (float)FEATURE_PRICE_UAH;
$days  = (int)FEATURE_DAYS;

$pdo = db();
$pdo->beginTransaction();

try {
  $st = $pdo->prepare('SELECT id, user_id, featured_until FROM listings WHERE id=? LIMIT 1');
  $st->execute([$listingId]);
  $l = $st->fetch(PDO::FETCH_ASSOC);

  if (!$l) json_err('Оголошення не знайдено', 404);
  if ((int)$l['user_id'] !== $uid) json_err('Немає доступу до цього оголошення', 403);

  if (!empty($l['featured_until']) && strtotime((string)$l['featured_until']) > time()) {
    $pdo->commit();
    json_ok([
      'already' => true,
      'listing_id' => $listingId,
      'featured_until' => $l['featured_until']
    ]);
  }

  $st = $pdo->prepare('SELECT balance_uah FROM users WHERE id=? FOR UPDATE');
  $st->execute([$uid]);
  $bal = (float)($st->fetchColumn() ?: 0);

  if ($bal < $price) {
    $pdo->rollBack();
    json_err('Недостатньо коштів', 402, [
      'balance_uah' => $bal,
      'need_uah' => $price
    ]);
  }

  $pdo->prepare('UPDATE users SET balance_uah = balance_uah - ? WHERE id=?')
      ->execute([$price, $uid]);

  $pdo->prepare('UPDATE listings
                 SET is_featured = 1,
                     featured_until = DATE_ADD(NOW(), INTERVAL ? DAY)
                 WHERE id = ?')
      ->execute([$days, $listingId]);

  $pdo->prepare('INSERT INTO balance_transactions (user_id, amount, reason, meta) VALUES (?,?,?,?)')
      ->execute([
        $uid,
        -$price,
        'feature_listing',
        json_encode(['listing_id' => $listingId, 'days' => $days], JSON_UNESCAPED_UNICODE)
      ]);

  $st = $pdo->prepare('SELECT balance_uah FROM users WHERE id=?');
  $st->execute([$uid]);
  $newBal = (float)($st->fetchColumn() ?: 0);

  $st = $pdo->prepare('SELECT featured_until FROM listings WHERE id=?');
  $st->execute([$listingId]);
  $until = (string)($st->fetchColumn() ?: '');

  $pdo->commit();

  json_ok([
    'listing_id' => $listingId,
    'paid_uah' => $price,
    'balance_uah' => $newBal,
    'featured_until' => $until,
    'message' => 'Оголошення додано в рекомендовані'
  ]);

} catch (Throwable $e) {
  if ($pdo->inTransaction()) {
    $pdo->rollBack();
  }
  json_err('DB error: ' . $e->getMessage(), 500);
}