<?php
require __DIR__.'/../_bootstrap.php';
require_method('POST');

$user = current_user();
if(!$user) json_err('Не авторизовано',401);

$in = read_json();
$name = isset($in['name']) ? trim((string)$in['name']) : null;
$city = trim($in['city'] ?? '');
$phone = trim($in['phone'] ?? '');
$pref = trim($in['pref'] ?? '');

$pdo = db();
$pdo->beginTransaction();
try {
  // опційно оновити ім'я
  if($name !== null){
    if(mb_strlen($name) < 2) { $pdo->rollBack(); json_err('Імʼя закоротке'); }
    $st1 = $pdo->prepare('UPDATE users SET name=? WHERE id=?');
    $st1->execute([$name, $user['id']]);
  }

  // профіль
  $st2 = $pdo->prepare('INSERT INTO user_profiles (user_id,city,phone,pref)
                        VALUES (?,?,?,?)
                        ON DUPLICATE KEY UPDATE
                          city=VALUES(city),
                          phone=VALUES(phone),
                          pref=VALUES(pref),
                          updated_at=CURRENT_TIMESTAMP');
  $st2->execute([$user['id'], $city, $phone, $pref]);

  $pdo->commit();

  // побудувати оновленого користувача
  $_SESSION['uid'] = $user['id']; // гарантуємо активність
  $updated = current_user();
  json_ok(['user'=>$updated]);

} catch(Throwable $e){
  if($pdo->inTransaction()) $pdo->rollBack();
  json_err('DB error: '.$e->getMessage(),500);
}
