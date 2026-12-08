<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\MaterialResource;
use App\Models\Material;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class MaterialController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $materials = Material::query()
            ->when($request->query('category'), fn ($query, $category) => $query->where('category', $category))
            ->orderBy('created_at')
            ->orderBy('id')
            ->get();

        return MaterialResource::collection($materials);
    }

    public function show(Material $material): MaterialResource
    {
        return (new MaterialResource($material))->withContent();
    }
}
