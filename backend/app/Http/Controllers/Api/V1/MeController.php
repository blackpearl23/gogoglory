<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\MeResource;
use Illuminate\Http\Request;

class MeController extends Controller
{
    public function show(Request $request): MeResource
    {
        return new MeResource($request->user());
    }

    public function update(Request $request): MeResource
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'min:3', 'max:60'],
            'dailyTarget' => ['sometimes', 'integer', 'min:5', 'max:200'],
        ], ['name.min' => 'Nama akun minimal 3 karakter.']);

        $user = $request->user();
        $user->fill(array_filter([
            'name' => isset($data['name']) ? trim($data['name']) : null,
            'daily_target' => $data['dailyTarget'] ?? null,
        ], fn (mixed $value) => $value !== null))->save();

        return new MeResource($user);
    }
}
