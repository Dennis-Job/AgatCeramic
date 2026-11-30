<?php

namespace App\Enums;

enum SeoRobots: string
{
    case IndexFollow = 'index,follow';
    case IndexNofollow = 'index,nofollow';
    case NoindexFollow = 'noindex,follow';
    case NoindexNofollow = 'noindex,nofollow';
}
