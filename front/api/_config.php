<?php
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
    'secure' => false,   // true на HTTPS
    'httponly' => true,
    'samesite' => 'Lax',
  ],
];
