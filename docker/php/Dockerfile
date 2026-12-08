FROM php:8.4-cli-alpine

# CA tambahan (opsional) untuk jaringan dengan proxy HTTPS
COPY certs/ /usr/local/share/ca-certificates/
RUN update-ca-certificates 2>/dev/null || true

RUN apk add --no-cache git unzip libzip libpq icu-libs libpng libjpeg-turbo libwebp freetype \
 && apk add --no-cache --virtual .build-deps $PHPIZE_DEPS libzip-dev postgresql-dev icu-dev linux-headers \
      libpng-dev libjpeg-turbo-dev libwebp-dev freetype-dev \
 && docker-php-ext-configure gd --with-jpeg --with-webp --with-freetype \
 && docker-php-ext-install pdo_pgsql zip intl bcmath pcntl gd \
 && apk del .build-deps

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
ENV COMPOSER_ALLOW_SUPERUSER=1
WORKDIR /var/www/html
