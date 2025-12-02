<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');

$cfg = require __DIR__ . '/_config.php';

/** ---- Session cookie flags (працює і на http localhost) ---- */
$httpsOn = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ((int)($_SERVER['SERVER_PORT'] ?? 0) === 443);
$host    = $_SERVER['HTTP_HOST'] ?? 'localhost';

/* Якщо в конфігу secure не заданий — визначимо автоматично.
   Якщо заданий, але ти на localhost без https — форсуємо false. */
$secureCfg = $cfg['session']['secure'] ?? null;
$secure = ($secureCfg === null) ? $httpsOn : (bool)$secureCfg;
if (!$httpsOn && ($host === 'localhost' || $host === '127.0.0.1')) {
  $secure = false;
}

session_name($cfg['session']['name'] ?? 'AUTOMINDSESS');
session_set_cookie_params([
  'lifetime' => 60*60*24*7,
  'path'     => '/',
  'secure'   => $secure,            // на http локально буде false — це ОК
  'httponly' => $cfg['session']['httponly'] ?? true,
  'samesite' => $cfg['session']['samesite'] ?? 'Lax'
]);
ini_set('session.use_strict_mode','1');
session_start();

/* 🔧 Сумісність: якщо десь ставили $_SESSION['uid'], мапимо на user_id */
if (isset($_SESSION['uid']) && !isset($_SESSION['user_id'])) {
  $_SESSION['user_id'] = (int)$_SESSION['uid'];
}

/** ---- DB ---- */
function db(): PDO {
  static $pdo; global $cfg; if($pdo) return $pdo;
  $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=%s',
    $cfg['db']['host'],$cfg['db']['port'],$cfg['db']['name'],$cfg['db']['charset']);
  $pdo = new PDO($dsn, $cfg['db']['user'], $cfg['db']['pass'], [
    PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,
  ]);
  return $pdo;
}
function json_ok($data, int $code=200){ http_response_code($code); echo json_encode($data, JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES); exit; }
function json_err(string $msg, int $code=400){ json_ok(['error'=>$msg], $code); }
function read_json(): array { $raw=file_get_contents('php://input'); if($raw==='') return []; $d=json_decode($raw,true); return is_array($d)?$d:[]; }
function require_method(string $m){ if(strtoupper($_SERVER['REQUEST_METHOD']??'')!==strtoupper($m)) json_err('Method not allowed',405); }

/* ✅ Єдина точка правди: тепер завжди читаємо $_SESSION['user_id'] */
function current_user(): ?array {
  if(empty($_SESSION['user_id'])) return null;
  $pdo=db();
  $st=$pdo->prepare('SELECT id,name,email FROM users WHERE id=? LIMIT 1'); $st->execute([$_SESSION['user_id']]);
  $u=$st->fetch(); if(!$u) return null;
  $st2=$pdo->prepare('SELECT city,phone,pref FROM user_profiles WHERE user_id=? LIMIT 1'); $st2->execute([$u['id']]);
  $u['profile']=$st2->fetch()?:['city'=>null,'phone'=>null,'pref'=>null];
  return $u;
}
