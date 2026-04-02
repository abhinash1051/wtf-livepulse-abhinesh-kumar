# Build stage
FROM node:18-alpine as build-stage
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Production stage
FROM nginx:stable-alpine
COPY --from=build-stage /app/dist /usr/share/nginx/html
# Copy a simple nginx config to handle SPA routing if needed
# For now, standard alpine nginx serves on 80 by default.
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
