<?php
require_once __DIR__ . '/../_bootstrap.php';

echo json_encode([
  'ok' => true,
  'data' => [
    ['id' => 1, 'name' => 'Basic', 'price' => 500],
    ['id' => 2, 'name' => 'Pro', 'price' => 1000],
    ['id' => 3, 'name' => 'VIP', 'price' => 2000],
  ]
]);