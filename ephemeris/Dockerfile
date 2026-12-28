FROM python:3.13-slim
RUN apt-get update && apt-get install -y --no-install-recommends build-essential && rm -rf /var/lib/apt/lists/*
WORKDIR /srv
COPY requirements.lock .
RUN pip install --no-cache-dir -r requirements.lock
COPY app ./app
COPY LICENSE NOTICE ./
# Swiss Ephemeris 3 has data for 1200-2400 built in. ./ephe is only for files Astrodienst may supply.
COPY ephe ./ephe
ENV SE_EPHE_PATH=/srv/ephe REQUIRE_EPHE_FILES=true PYTHONTZPATH=""
USER 10001
HEALTHCHECK CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8000/healthz')"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
