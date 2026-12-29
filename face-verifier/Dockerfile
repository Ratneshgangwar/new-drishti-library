FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.5.1 torchvision==0.20.1 && pip install --no-cache-dir deepface==0.0.95 tensorflow==2.19.1 tf-keras==2.19.0 gunicorn==23.0.0
COPY app.py .
RUN python -c "from deepface import DeepFace; DeepFace.build_model('Facenet512'); from deepface.modules import modeling; modeling.build_model(task='spoofing', model_name='Fasnet')"
CMD ["sh","-c","exec gunicorn --bind 0.0.0.0:${PORT:-8080} --workers 1 --timeout 90 app:app"]
