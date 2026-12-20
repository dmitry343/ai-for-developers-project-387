<?php

declare(strict_types=1);

/*
 * Russian validation messages of the API (`errors` of a 422 `validation_failed`). Only the rules the
 * API uses; :attribute is the field's name for people from `attributes` below.
 */
return [
    'between' => [
        'numeric' => 'Поле «:attribute» должно быть от :min до :max.',
    ],
    'date' => 'Поле «:attribute» должно быть корректной датой.',
    'email' => 'Поле «:attribute» должно быть корректным адресом электронной почты.',
    'max' => [
        'string' => 'Поле «:attribute» должно содержать не больше :max символов.',
    ],
    'integer' => 'Поле «:attribute» должно быть целым числом.',
    'min' => [
        'string' => 'Поле «:attribute» должно содержать не меньше :min символов.',
    ],
    'regex' => 'Поле «:attribute» имеет неверный формат.',
    'required' => 'Поле «:attribute» обязательно.',
    'string' => 'Поле «:attribute» должно быть строкой.',

    'custom' => [
        'id' => [
            'regex' => 'Только строчные латинские буквы, цифры и дефис; дефис не в начале, не в конце и не два подряд.',
            'unique' => 'Этот идентификатор уже занят. Выберите другой.',
        ],
        'start' => [
            'regex' => 'Укажите время начала в формате ISO 8601 со смещением, например 2026-12-08T10:00:00+03:00.',
            'date' => 'Укажите время начала в формате ISO 8601 со смещением, например 2026-12-08T10:00:00+03:00.',
        ],
    ],

    'attributes' => [
        'start' => 'время начала',
        'guestName' => 'имя',
        'guestEmail' => 'email',
        'guestTopic' => 'тема встречи',
        'guestComment' => 'комментарий',
        'id' => 'идентификатор',
        'name' => 'название',
        'description' => 'описание',
        'durationMinutes' => 'длительность',
    ],
];
