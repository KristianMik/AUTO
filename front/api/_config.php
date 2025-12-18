<?php

if (!defined('FEATURE_PRICE_UAH')) define('FEATURE_PRICE_UAH', 20.00);
if (!defined('FEATURE_DAYS'))      define('FEATURE_DAYS', 7);
if (!defined('FEATURE_LIMIT'))     define('FEATURE_LIMIT', 12);

return [
  'db' => [
    'host' => getenv('DB_HOST') ?: '127.0.0.1',
    'port' => getenv('DB_PORT') ?: '3306',
    'name' => getenv('DB_NAME') ?: 'automind',
    'user' => getenv('DB_USER') ?: 'root',
    'pass' => getenv('DB_PASS') ?: '1234',
    'charset' => 'utf8mb4',
  ],
  'session' => [
    'name' => 'AUTOMINDSESSID',
    'secure' => false,  
    'httponly' => true,
    'samesite' => 'Lax',
  ],
];
