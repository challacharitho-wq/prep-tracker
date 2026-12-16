FROM node:24-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY server.js ./
COPY public ./public
ENV PORT=3030
ENV DB_PATH=/app/data/prep.db
EXPOSE 3030
CMD ["npm", "start"]
