<?php

namespace App\Exceptions;

use Exception;
use Illuminate\Contracts\Debug\ShouldntReport;
use Illuminate\Http\JsonResponse;

/**
 * Kesalahan domain yang diharapkan (aturan bisnis), dirender sebagai {code, message, data}.
 */
class ApiException extends Exception implements ShouldntReport
{
    public function __construct(
        public readonly int $status,
        public readonly string $errorCode,
        string $message,
        public readonly mixed $data = null,
    ) {
        parent::__construct($message);
    }

    public static function notFound(string $message = 'Data tidak ditemukan.'): self
    {
        return new self(404, 'NOT_FOUND', $message);
    }

    public static function validation(string $message): self
    {
        return new self(422, 'VALIDATION', $message);
    }

    public static function conflict(string $code, string $message, mixed $data = null): self
    {
        return new self(409, $code, $message, $data);
    }

    public function render(): JsonResponse
    {
        return response()->json(array_filter([
            'code' => $this->errorCode,
            'message' => $this->getMessage(),
            'data' => $this->data,
        ], fn (mixed $value) => $value !== null), $this->status);
    }
}
