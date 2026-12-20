FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Crear usuario no-root por seguridad
RUN groupadd --system mlapp && useradd --system --gid mlapp mlapp

COPY requirements.txt .
RUN pip install --index-url https://download.pytorch.org/whl/cpu torch>=2.4.0 && \
    pip install -r requirements.txt

COPY app ./app

USER mlapp

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
