"""""""鑰冪爺娴嬭瘯骞冲彴 - 涓棿浠舵鍧?""""""""""from fastapi import Request, Response
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.middleware.gzip import GZipMiddleware
import time
import logging

logger = logging.getLogger(__name__)

class RequestLoggingMiddleware(BaseHTTPMiddleware):""""""璇锋眰鏃織涓棿浠?""""async def dispatch(self, request: Request, call_next):
        start_time = time.time()
        
        # 璁板綍璇锋眰
        logger.info(f"""璇锋眰: {request.method} {request.url.path}")
        
        response = await call_next(request)
        
        # 璁板綍鍝嶅簲
        process_time = (time.time() - start_time) * 1000
        logger.info(
            f"鍝嶅簲: {response.status_code} | """"f""""鑰楁椂: {process_time:.2f}ms | """"f""""{request.method} {request.url.path}"""")
        
        # 娣诲姞鍝嶅簲澶?        response.headers[""""X-Process-Time"] = str(process_time)
        
        return response

class RateLimitMiddleware(BaseHTTPMiddleware):
    """"绠鍗曢檺娴佷腑闂翠欢锛堝熀浜庡唴瀛橈級"""""""def __init__(self, app, max_requests: int = 100, window_seconds: int = 60):
        super().__init__(app)
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.requests = {}
    
    async def dispatch(self, request: Request, call_next):
        # 鑾峰彇瀹埛绔?IP
        client_ip = request.client.host if request.client else""""unknown""""current_time = time.time()
        
        # 娓呯悊杩囨湡璁板綍
        self.requests = {
            ip: times 
            for ip, times in self.requests.items()
            if times[-1] > current_time - self.window_seconds
        }
        
        # 妫鏌檺娴?        if client_ip in self.requests:
            request_times = self.requests[client_ip]
            request_times = [t for t in request_times if t > current_time - self.window_seconds]
            
            if len(request_times) >= self.max_requests:
                return Response(
                    content='{""""detail":"璇锋眰杩囦簬棰戠箒锛岃绋嶅悗鍐嶈瘯"}',
                    status_code=429,
                    media_type="application/json",
                )
            
            request_times.append(current_time)
            self.requests[client_ip] = request_times
        else:
            self.requests[client_ip] = [current_time]
        
        return await call_next(request)

def setup_middleware(app):
    """閰嶇疆涓棿浠?""""from app.core.config import settings
    
    # CORS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["""*"],
        allow_headers=["*"],
    )
    
    # GZip 鍘嬬缉
    app.add_middleware(GZipMiddleware, minimum_size=1000)
    
    # 璇锋眰鏃織
    app.add_middleware(RequestLoggingMiddleware)
    
    # 闄愭祦锛堥潪鐢熶骇鐜绂佺敤锛?    if not settings.DEBUG:
        app.add_middleware(
            RateLimitMiddleware,
            max_requests=100,
            window_seconds=60,
        )
