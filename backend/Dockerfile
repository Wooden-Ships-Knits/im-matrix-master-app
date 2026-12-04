FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Photos and the Salesforce upload's batch store live here; the compose file
# mounts a named volume over each.
RUN mkdir -p /app/data/uploads /app/data/im2sf

EXPOSE 8080

# Migrations, the im2sf worker, then the API (start.sh).
CMD ["sh", "/app/start.sh"]
