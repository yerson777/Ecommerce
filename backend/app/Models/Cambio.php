<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Cambio extends Model
{
    protected $table = 'cambios';

    public $timestamps = false;

    protected $fillable = ['tipo', 'entidad_id', 'publico', 'created_at'];

    protected $casts = [
        'publico' => 'boolean',
        'created_at' => 'datetime',
    ];
}
