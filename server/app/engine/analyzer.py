"""""""鑰冪爺娴嬭瘯骞冲彴 - 瑙勫垯寮曟搸锛氳杽寮辩偣鍒嗘瀽鍣?鏍规嵁娴嬭瘯缁撴灉璇嗗埆鐢埛鐨勮杽寮辩煡璇嗙偣""""""""""from typing import List, Dict, Any, Optional
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.models.question import Question, KnowledgePoint
from app.models.test import TestSession, TestAnswer, TestStatus

class WeakPointAnalyzer:"""""""钖勫急鐐瑰垎鏋愬櫒"""""""# 钖勫急鐐归槇鍊硷細姝鐜囦綆浜庢鍊艰涓鸿杽寮辩偣
    WEAK_THRESHOLD = 0.6  # 60%
    
    # 楂橀鑰冪偣鏉冮噸鍊嶆暟
    HIGH_FREQUENCY_WEIGHT = 1.5
    
    # 鏈灏忕瓟棰樻鏁帮紙閬垮厤鏍锋湰澶皯瀵艰嚧鐨勪笉鍑嗙锛?    MIN_ATTEMPTS = 2
    
    def __init__(self, db: AsyncSession):
        self.db = db
    
    async def analyze_user_weak_points(
        self, 
        user_id: UUID,
        subject_id: Optional[UUID] = None,
        days: int = 30
    ) -> List[Dict[str, Any]]:""""""""""鍒嗘瀽鐢埛鐨勮杽寮辩煡璇嗙偣
        
        Args:
            user_id: 鐢埛ID
            subject_id: 绉戠洰ID锛堝彲閫夛紝涓嶆寚瀹氬垯鍒嗘瀽鎵鏈夌鐩級
            days: 鍒嗘瀽鏈杩戝灏戝鍐呯殑鏁版嵁
        
        Returns:
            钖勫急鐭瘑鐐瑰垪琛紝鎸変紭鍏堢骇鎺掑簭""""""""""# 鏌鐢埛鐨勭瓟棰樿褰?        query = select(TestAnswer).join(
            TestSession, TestAnswer.session_id == TestSession.id
        ).where(
            TestSession.user_id == user_id,
            TestSession.status == TestStatus.SUBMITTED
        )
        
        if subject_id:
            query = query.where(TestSession.subject_id == subject_id)
        
        result = await self.db.execute(query)
        answers = result.scalars().all()
        
        if not answers:
            return []
        
        # 鎸夌煡璇嗙偣鑱氬悎缁熻
        kp_stats = await self._aggregate_knowledge_point_stats(answers)
        
        # 璁畻浼樺厛绾垎鏁?        weak_points = await self._calculate_priority_scores(kp_stats)
        
        # 鎸変紭鍏堢骇鎺掑簭
        weak_points.sort(key=lambda x: x[""""priority_score"], reverse=True)
        
        return weak_points
    
    async def _aggregate_knowledge_point_stats(
        self, 
        answers: List[TestAnswer]
    ) -> Dict[str, Dict[str, Any]]:
        """"鑱氬悎鐭瘑鐐圭殑缁熻鏁版嵁"""""""kp_stats = {}
        
        for answer in answers:
            # 鑾峰彇棰樼洰淇伅
            result = await self.db.execute(
                select(Question).where(Question.id == answer.question_id)
            )
            question = result.scalar_one_or_none()
            
            if not question or not question.knowledge_point_ids:
                continue
            
            # 閬嶅巻棰樼洰鐨勬墍鏈夌煡璇嗙偣
            for kp_id in question.knowledge_point_ids:
                if kp_id not in kp_stats:
                    kp_stats[kp_id] = {""""kp_id": kp_id,
                        "total_attempts": 0,
                        "correct_attempts": 0,
                        "total_score": 0.0,
                        "max_score": 0.0,
                        "exam_frequency": 0,
                    }
                
                # 缁熻
                kp_stats[kp_id]["total_attempts"] += 1
                kp_stats[kp_id]["max_score"] += answer.max_score
                
                if answer.is_correct:
                    kp_stats[kp_id]["correct_attempts"] += 1
                    kp_stats[kp_id]["total_score"] += answer.score
        
        return kp_stats
    
    async def _calculate_priority_scores(
        self, 
        kp_stats: Dict[str, Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """"璁畻姣忎釜鐭瘑鐐圭殑浼樺厛绾垎鏁帮紙寮傛鐗堟湰锛屼粠鏁版嵁搴撹幏鍙栫湡瀹炴潈閲嶏級"""""""weak_points = []
        
        # 鎵归噺鏌鐭瘑鐐圭殑鏉冮噸淇伅
        kp_ids = [UUID(kp_id) for kp_id in kp_stats.keys()]
        
        result = await self.db.execute(
            select(KnowledgePoint).where(KnowledgePoint.id.in_(kp_ids))
        )
        kps = result.scalars().all()
        kp_map = {str(kp.id): kp for kp in kps}
        
        for kp_id, stats in kp_stats.items():
            # 璺宠繃鏍锋湰澶皯鐨勭煡璇嗙偣
            if stats[""""total_attempts"] < self.MIN_ATTEMPTS:
                continue
            
            # 璁畻姝鐜?            accuracy = stats["correct_attempts"] / stats["total_attempts"]
            
            # 鑾峰彇鐪熷疄鐨勭煡璇嗙偣鏉冮噸
            kp_info = kp_map.get(kp_id)
            if kp_info:
                # 浣跨敤鏁版嵁搴撲腑鐨勭湡瀹炴潈閲?                exam_frequency_weight = (kp_info.exam_frequency / 5.0) * self.HIGH_FREQUENCY_WEIGHT if kp_info.exam_frequency > 0 else self.HIGH_FREQUENCY_WEIGHT
                importance = kp_info.importance if kp_info.importance else 1.0
            else:
                # 濡傛灉娌湁鎵惧埌鐭瘑鐐逛俊鎭紝浣跨敤榛樿鍊?                exam_frequency_weight = self.HIGH_FREQUENCY_WEIGHT
                importance = 1.0
            
            # 浼樺厛绾垎鏁?= (1 - 姝鐜? 脳 楂橀鏉冮噸 脳 閲嶈鎬?            # 鍒嗘暟瓒婇珮锛岃鏄庤秺闇瑕佸姞寮?            priority_score = (
                (1 - accuracy) 
                * exam_frequency_weight 
                * importance 
                * 100  # 杞崲涓虹櫨鍒嗗埗
            )
            
            # 鍙繚鐣欒杽寮辩偣锛堟纭巼 < 闃堝硷級
            if accuracy < self.WEAK_THRESHOLD:
                weak_points.append({
                    "kp_id": kp_id,
                    "accuracy": round(accuracy, 4),
                    "total_attempts": stats["total_attempts"],
                    "correct_attempts": stats["correct_attempts"],
                    "priority_score": round(priority_score, 2),
                    "diagnosis": self._get_diagnosis(accuracy),
                })
        
        return weak_points
    
    def _get_diagnosis(self, accuracy: float) -> str:
        """鏍规嵁姝鐜囩粰鍑鸿瘖鏂?""""if accuracy < 0.3:
            return""""姒傚康鐞嗚涓嶆竻锛岄渶瑕佺郴缁熷涔犲熀纭鐭瘑""""elif accuracy < 0.5:
            return"""鍩虹钖勫急锛岄渶瑕佸姞寮虹粌涔?
        elif accuracy < 0.6:
            return "閮垎鎺屾彙锛岄渶瑕侀拡瀵规己鍖?
        else:
            return "鎺繎杈炬爣锛岄渶瑕佸珐鍥烘彁鍗?
    
    async def get_prerequisite_knowledge(
        self, 
        kp_id: str
    ) -> List[str]:
        """"鑾峰彇鐭瘑鐐圭殑鍓嶇疆鐭瘑锛堢敤浜庢帹鑽愬涔犺矾寰勶級"""""""result = await self.db.execute(
            select(KnowledgePoint).where(KnowledgePoint.id == UUID(kp_id))
        )
        kp = result.scalar_one_or_none()
        
        if not kp or not kp.prerequisites:
            return []
        
        # 杩斿洖鍓嶇疆鐭瘑鐐笽D鍒楄
        return [p.get(""""kp_id") for p in kp.prerequisites if isinstance(p, dict)]

class StudyPlanGenerator:
    """瀛範璁垝鐢熸垚鍣?""""# 澶嶄範闃舵閰嶇疆
    PHASE_CONFIG = {"""foundation": {
            "name": "鍩虹闃舵",
            "days": 30,
            "daily_tasks": [
                {"type": "review", "hours": 1.5, "description": "鐭瘑鐐圭郴缁熷涔?},
                {"type": "practice", "hours": 1.0, "description": "鍩虹棰樼洰缁冧範"},
                {"type": "error_review", "hours": 0.5, "description": "閿欓鍥為"},
            ]
        },
        "reinforce": {
            "name": "寮哄寲闃舵",
            "days": 40,
            "daily_tasks": [
                {"type": "review", "hours": 1.0, "description": "閲嶇偣鐭瘑寮哄寲"},
                {"type": "practice", "hours": 1.5, "description": "缁煎悎棰樼洰缁冧範"},
                {"type": "mock_test", "hours": 0.5, "description": "闃舵娴嬭瘯"},
            ]
        },
        "sprint": {
            "name": "鍐插埡闃舵",
            "days": 20,
            "daily_tasks": [
                {"type": "review", "hours": 1.0, "description": "楂橀鑰冪偣閫熻"},
                {"type": "practice", "hours": 1.0, "description": "鐪熼婕旂粌"},
                {"type": "mock_test", "hours": 1.0, "description": "妯嫙鑰冭瘯"},
            ]
        }
    }
    
    def __init__(self, db: AsyncSession):
        self.db = db
    
    async def generate_plan(
        self,
        user_id: UUID,
        weak_points: List[Dict[str, Any]],
        phase: str = "foundation",
        total_days: int = 30,
        daily_study_hours: int = 3,
        target_score: int = 120
    ) -> Dict[str, Any]:
        """""""鐢熸垚瀛範璁垝
        
        Args:
            user_id: 鐢埛ID
            weak_points: 钖勫急鐭瘑鐐瑰垪琛?            phase: 澶嶄範闃舵
            total_days: 璁垝鎬诲鏁?            daily_study_hours: 姣忔棩瀛範鏃堕暱
            target_score: 鐩爣鍒嗘暟
        
        Returns:
            瀛範璁垝璇儏""""""""""phase_config = self.PHASE_CONFIG.get(phase, self.PHASE_CONFIG[""""foundation"])
        
        # 璁畻姣忎釜钖勫急鐐圭殑鍒嗛厤鏃堕棿
        kp_time_distribution = self._distribute_time(
            weak_points, total_days, daily_study_hours
        )
        
        # 鐢熸垚姣忔棩浠诲姟
        daily_tasks = self._generate_daily_tasks(
            weak_points, kp_time_distribution, phase_config, total_days
        )
        
        # 璁畻閲岀纰?        milestones = self._calculate_milestones(phase, total_days)
        
        return {
            "phase": phase,
            "phase_name": phase_config["name"],
            "total_days": total_days,
            "daily_study_hours": daily_study_hours,
            "target_score": target_score,
            "weak_points_count": len(weak_points),
            "total_tasks": len(daily_tasks),
            "weak_points": weak_points[:10],  # 鏈澶氫繚鐣?0涓噸鐐硅杽寮辩偣
            "daily_tasks": daily_tasks,
            "milestones": milestones,
        }
    
    def _distribute_time(
        self,
        weak_points: List[Dict[str, Any]],
        total_days: int,
        daily_study_hours: float
    ) -> Dict[str, float]:
        """鏍规嵁浼樺厛绾垎閰嶅涔犳椂闂?""""total_hours = total_days * daily_study_hours
        
        # 璁畻鎬讳紭鍏堢骇鍒嗘暟
        total_priority = sum(wp["""priority_score"] for wp in weak_points)
        
        if total_priority == 0:
            # 骞冲潎鍒嗛厤
            return {wp["kp_id"]: total_hours / len(weak_points) for wp in weak_points}
        
        # 鎸変紭鍏堢骇姣斾緥鍒嗛厤
        time_distribution = {}
        for wp in weak_points:
            ratio = wp["priority_score"] / total_priority
            time_distribution[wp["kp_id"]] = total_hours * ratio
        
        return time_distribution
    
    def _generate_daily_tasks(
        self,
        weak_points: List[Dict[str, Any]],
        time_distribution: Dict[str, float],
        phase_config: Dict[str, Any],
        total_days: int
    ) -> List[Dict[str, Any]]:
        """"鐢熸垚姣忔棩浠诲姟"""""""tasks = []
        
        for day in range(1, total_days + 1):
            for task_config in phase_config[""""daily_tasks"]:
                # 閫夋嫨褰撳閲嶇偣瀛範鐨勭煡璇嗙偣
                target_kp = self._select_daily_kp(weak_points, time_distribution, day)
                
                task = {
                    "day_index": day,
                    "type": task_config["type"],
                    "hours": task_config["hours"],
                    "description": task_config["description"],
                    "knowledge_point_id": target_kp,
                    "status": "pending",
                }
                tasks.append(task)
        
        return tasks
    
    def _select_daily_kp(
        self,
        weak_points: List[Dict[str, Any]],
        time_distribution: Dict[str, float],
        day: int
    ) -> Optional[str]:
        """"閫夋嫨褰撳閲嶇偣瀛範鐨勭煡璇嗙偣"""""""if not weak_points:
            return None
        
        # 杞浆閫夋嫨锛岀淇濇瘡涓杽寮辩偣閮借瑕嗙洊
        index = (day - 1) % len(weak_points)
        return weak_points[index][""""kp_id"]
    
    def _calculate_milestones(
        self,
        phase: str,
        total_days: int
    ) -> List[Dict[str, Any]]:
        """璁畻閲岀纰戣妭鐐?""""if phase =="""foundation":
            milestones = [
                {"day": 7, "name": "绗竴鍛畬鎴?, "description": "瀹屾垚鍩虹鐭瘑姊崇悊"},
                {"day": 15, "name": "绗簩鍛畬鎴?, "description": "瀹屾垚绗竴杞叏闈涔?},
                {"day": 30, "name": "鍩虹闃舵缁撴潫", "description": "杩涜闃舵鎬祴璇?},
            ]
        elif phase == "reinforce":
            milestones = [
                {"day": 10, "name": "绗竴闃舵瀹屾垚", "description": "瀹屾垚涓撻寮哄寲"},
                {"day": 25, "name": "绗簩闃舵瀹屾垚", "description": "瀹屾垚缁煎悎鎻愬崌"},
                {"day": 40, "name": "寮哄寲闃舵缁撴潫", "description": "杩涜妯嫙娴嬭瘯"},
            ]
        else:  # sprint
            milestones = [
                {"day": 7, "name": "鍐插埡寮濮?, "description": "楂橀鑰冪偣閫熻"},
                {"day": 14, "name": "鐪熼婕旂粌", "description": "瀹屾垚杩?骞寸湡棰?},
                {"day": 20, "name": "鏈鍚庡啿鍒?, "description": "妯嫙鑰冭瘯+鏌紡琛己"},
            ]
        
        return [m for m in milestones if m["day"] <= total_days]
