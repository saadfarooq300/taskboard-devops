FROM nginx:stable-alpine
# Install security updates that are newer than the base image.
RUN apk upgrade --no-cache
# Let nginx run as a normal user instead of root.
RUN sed -i -e '/^user /d' -e 's#^pid .*#pid /tmp/nginx.pid;#' /etc/nginx/nginx.conf \
  && chown -R nginx:nginx /etc/nginx/conf.d /var/cache/nginx
USER nginx
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 BACKEND_HOST=backend:3000
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY index.html style.css app.js favicon.svg /usr/share/nginx/html/
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
