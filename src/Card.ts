import { Class, Element, Rarity, PotentialType, GAME_CONFIG, RuleType, TargetType } from './Constants.js';
import { Rule, RuleTarget } from './CardRule.js';
import { Util } from './util/Util.js';

export class Card{
	name: string;
	fullname: string;
    char: string;
	rarity: Rarity;
	class: Class;
	element: Element;
	potType: PotentialType;

	phase: string[] = [];

	baseHp: number ;
	baseAtk: number ;

	hp: number;
	atk: number;
	currentHp: number = 100; // percentage

	level: number = 60;
	star: number = 5;
	bond: number = 5;
	potential: number = 12;
	potentialBoxes: boolean[] | null = null;
	coolDown: number;

	img: string;
	limitLevel: number = -1;

	star3Rule: Rule[] = [];
	star5Rule: Rule[] = [];
	pot6Rule: Rule[] = [];
	pot12Rule: Rule[] = [];

	attackRule: Rule[] = [];

	skillLv1Rule: Rule[] = [];
	skillLv2Rule: Rule[] = [];
	skillLv3Rule: Rule[] = [];

	skillRule: Rule[] = [];

	constructor(name?: string, char?: string, rarity?: Rarity){
		this.name = name;
		this.char = char;
		this.rarity = rarity;
	}

	hasPhase(phase: string | string[]) : boolean{
		const phaseArr = Array.isArray(phase) ? phase : [phase];
		return phaseArr.findIndex( p => this.phase.includes(p)) != -1;
	}
	setPhase(phase: string | string[]){
		const phaseArr = Array.isArray(phase) ? phase : [phase];
		this.phase = [];
		phaseArr.forEach( p => this.phase.push(p));
	}
	addPhase(phase: string){
		this.phase.push(phase);
	}
	removePhase(phase: string){
		this.phase = this.phase.filter(e=>e != phase);
	}

	initSkill(){
		if (this.star >= 4) this.skillRule = this.skillLv3Rule;
		else if (this.star >= 2) this.skillRule = this.skillLv2Rule;
		else this.skillRule = this.skillLv1Rule;
	}

	getPassiveRuleSummary(){
		let ruleArr : Rule[] = [];
		if (this.star >= 3) ruleArr = ruleArr.concat(this.star3Rule);
		if (this.star == 5)	ruleArr = ruleArr.concat(this.star5Rule);

		const isHighRarity = this.rarity == Rarity.SSR || this.rarity == Rarity.SR;
		if (this.isPotentialPassiveUnlocked(isHighRarity ? 6 : 3)) ruleArr = ruleArr.concat(this.pot6Rule);
		if (this.isPotentialPassiveUnlocked(isHighRarity ? 12 : 6)) ruleArr = ruleArr.concat(this.pot12Rule);
		return ruleArr;
	}

	getAttackRuleSummary(){
		this.initSkill();
		let ruleArr : Rule[] = [];
		ruleArr = ruleArr.concat(this.attackRule);
		ruleArr = ruleArr.concat(this.skillRule);
		return ruleArr;
	}

	private getCardVal(baseVal : number, potential : number) : number{
		let val : number = 0;
		val = Math.ceil(baseVal / Math.pow(Math.fround(1.05), 59)) * (0.5 + (0.1 * this.star));
		let bondVal = 0;
		if (this.bond > 0 && this.rarity != Rarity.N) {
			let bondVals = GAME_CONFIG.ROOM.DEFAULT;
			if (this.rarity == Rarity.SSR){
				bondVals = GAME_CONFIG.ROOM.SSR;
			}
			bondVal = bondVals.slice(0, this.bond).reduce((sum, e) => sum + e, 0);
		}
		val = Math.floor(val * Math.pow(Math.fround(1.05), this.getLevel()-1) * Math.fround(1+bondVal/100) * Math.fround(1+potential/100));

		return val;
	}

	getLevel() : number{
		if (this.limitLevel != -1 && this.level > this.limitLevel){
			return this.limitLevel;
		}
		return this.level;
	}

	getAtk() : number{
		if (this.atk != null){
			return Math.floor(this.atk);
		}
		if (this.baseAtk == null){
			return 0;
		}
		return this.getCardVal(this.baseAtk, this.getAtkPotential());
	}

	getHp() : number{
		if (this.hp != null){
			return Math.floor(this.hp);
		}
		if (this.baseHp == null){
			return 0;
		}
		return this.getCardVal(this.baseHp, this.getHpPotential());
	}

	getSelfHpUp() : number{
		const passiveRuleArr = this.getPassiveRuleSummary();
		const selfHpUp = passiveRuleArr.filter((r:Rule) =>r.type == RuleType.hpUp)
			.filter((r:Rule) => r.target == null || r.target.type.includes(TargetType.self))
			.map((r:Rule) => Util.getPercentNumber(r.value))
			.reduce((sum, e) => sum + e, 0);
		return selfHpUp;
	}

	getActualHp(extraHpUp: number) : number{
		return Math.floor(this.getHp() * (1+(this.getSelfHpUp()+Number(extraHpUp))/100));
	}

	getBp() : number{
		return Math.floor(this.getHp() + (this.getAtk() * 5));
	}

	getHpPotential() : number{
		return this.potentialBoxes == null
			? this.getPotentialPercent('hp', this.potential)
			: this.sumPotentialPercent('hp', this.potential, this.potentialBoxes);
	}

	getAtkPotential() : number{
		return this.potentialBoxes == null
			? this.getPotentialPercent('atk', this.potential)
			: this.sumPotentialPercent('atk', this.potential, this.potentialBoxes);
	}

	getPotentialPercent(hpOrAtk: string, tier: number) : number{
		return this.sumPotentialPercent(hpOrAtk, tier, null);
	}

	getPotentialBoxes() : { type: 'hp' | 'atk' | 'passive'; checked: boolean }[]{
		const table = this.getPotentialTable();
		const tier = this.getEffectivePotentialTier(this.potential, table.hp.length);
		const row = Math.max(0, tier - 1);
		return table.hp[row].map((hp, i) => ({
			type: hp > 0 ? 'hp' : table.atk[row][i] > 0 ? 'atk' : 'passive',
			checked: tier > 0 && (this.potentialBoxes == null || this.potentialBoxes[i] === true)
		}));
	}

	isPotentialPassiveUnlocked(tier: number) : boolean{
		const isHighRarity = this.rarity == Rarity.SSR || this.rarity == Rarity.SR;
		if (tier !== 6 && tier !== (isHighRarity ? 12 : 3)) return false;
		if (!(this.potential >= tier)) return false;
		if (this.potentialBoxes == null) return true;

		// Only the passive on the visible tier can be unchecked.
		const table = this.getPotentialTable();
		if (tier !== this.getEffectivePotentialTier(this.potential, table.hp.length)) return true;
		return this.getPotentialBoxes().find(box => box.type === 'passive')?.checked ?? true;
	}

	private getPotentialTable(){
		if (this.potType == PotentialType.A) return GAME_CONFIG.POTTYPE.A;
		if (this.potType == PotentialType.B) return GAME_CONFIG.POTTYPE.B;
		if (this.potType == PotentialType.C) return GAME_CONFIG.POTTYPE.C;
		return GAME_CONFIG.POTTYPE.D;
	}

	private getEffectivePotentialTier(tier: number, tableLength: number) : number{
		const maxTier = this.rarity == Rarity.R || this.rarity == Rarity.N ? 6 : tableLength;
		return tier > 0 ? Math.min(Math.ceil(tier), maxTier, tableLength) : 0;
	}

	private sumPotentialPercent(hpOrAtk: string, tier: number, boxes: boolean[] | null) : number{
		if (hpOrAtk !== 'hp' && hpOrAtk !== 'atk') throw new RangeError('Unknown potential stat: ' + hpOrAtk);
		const potArr = this.getPotentialTable()[hpOrAtk];
		const effectiveTier = this.getEffectivePotentialTier(tier, potArr.length);
		let sum = 0;
		for (let i = 0; i < effectiveTier; i++){
			sum += boxes != null && i === effectiveTier - 1
				? potArr[i].reduce((total, value, j) => boxes[j] === true ? total + value : total, 0)
				: potArr[i].reduce((a, b) => a + b);
		}
		return sum;
	}

	static loadCard(data:Object) : Card {
		const card = new Card();
		for (const key of Object.keys(data)) {
			card[key] = data[key];
		}
		
		return card;
	}

	static loadCardFromJson(name: string, data:Object, isLoadFulldata: boolean = true) : Card {
		let card = new Card();
		card.name = name;
		card = Card.updateCard(card, data, isLoadFulldata);
		return card;
	}

	updateCard(data: Object, isLoadFulldata: boolean = true) : Card{
		return Card.updateCard(this, data, isLoadFulldata);
	}

	static updateCard(card: Card, data:Object, isLoadFulldata: boolean = true) : Card {
		const simpleRules = isLoadFulldata ? ['attackRule', 'skillLv1Rule', 'skillLv2Rule', 'skillLv3Rule'] : [];
		const permRules = ['star3Rule', 'star5Rule', 'pot6Rule', 'pot12Rule'];
		for (const key of Object.keys(data)) {
			if (simpleRules.includes(key) || permRules.includes(key)) {
				const isPermRule = permRules.includes(key);
				card[key] = [];
				for (const ruleItem of data[key]){
					const rule = Rule.loadRule(ruleItem, isPermRule);
					rule.parentCardName = card.name;
					card[key].push(rule);
				}
			}
			else{
				card[key] = data[key];
			}
		}
		return card;
	}
}


export class Team{
	cards: Card[] = [];
	position: string[] = [];
	actionOrder: string[] = [];
	actionOrderByTurn: string[][] = [];
    team: any;

	reset(){
		this.cards = [];
		this.position = [];
		this.actionOrder = [];
	}

	addCard(card : Card, pos: number = null){
		if (card == null){
			return;
		}
		
		this.cards.push(card);
		this.actionOrder[this.cards.length-1] = card.name;

		if (pos != null){
            this.position[pos] = card.name;
        }
        else{
            this.position[this.cards.length] = card.name;
        }
	}

	updateActionOrder(name : string[]){
		this.actionOrder = name;
	}

	updateActionOrderByTurn(name : string[][]){
		this.actionOrderByTurn = name;
	}

	getCard(name: string) : Card | null {
		const result = this.cards.filter(e=> e.name == name);
		return result.length > 0 ? result[0] : null;
	}

	getCardByPos(posArr: number[]) : Card[]{
		const cards : Card[] = [];
		for (const pos of posArr){
			if (this.position.length >= pos){
				cards.push(this.getCard(this.position[pos]));
			}
		}
		return cards;
	}

	getCardByActionOrder(turn: number) : Card[]{
		const cards : Card[] = [];
		let turnOrder = this.actionOrderByTurn[turn] ? this.actionOrderByTurn[turn] : this.actionOrder;
		for (const name of turnOrder){
			cards.push(this.getCard(name));
		}
		return cards;
	}

	getBattlePower() : number{
		return this.cards.reduce((sum, card) => sum + card.getBp(), 0);
	}

	getCharCount(char : string) : number{
		return this.cards.filter(e=> e.char == char).length;
	}

	hasChar(char : string) : boolean{
		return this.getCharCount(char) > 0;
	}

	getClassCount(cardClass : Class) : number{
		return this.cards.filter(e=> e.class == cardClass).length;
	}

	hasClass(cardClass : Class) : boolean{
		return this.getClassCount(cardClass) > 0;
	}

	getElementCount(element : string) : number{
		return this.cards.filter(e=> e.element == element).length;
	}

	hasElement(element : string) : boolean{
		return this.getElementCount(element) > 0;
	}
}

export class CardCenter{
	private static cardData: {} = {};
	private static userCardData: {} = {};
	private static enemyCardData: {} = {};
	private static userEnemyCardData: {} = {};

	static setMainCardData(obj:{}){
		CardCenter.cardData = obj;
	}
	static addUserCardData(newObj:{}){
		CardCenter.concatData(CardCenter.userCardData, newObj);
	}

	static setEnemyData(obj:{}){
		CardCenter.enemyCardData = obj;
	}
	static addUserEnemyData(newObj:{}){
		CardCenter.concatData(CardCenter.userEnemyCardData, newObj);
	}
	static getEnemyData(){
		if (Object.keys(CardCenter.userEnemyCardData).length === 0){
			return CardCenter.enemyCardData;
		}
		let fullCardData = JSON.parse(JSON.stringify(CardCenter.enemyCardData));
		fullCardData = CardCenter.concatData(fullCardData, CardCenter.userEnemyCardData);
		return fullCardData;
	}
	static getEnemyList(){
		const activeEnemyNames = [];
		for (const [name, data] of Object.entries(CardCenter.getEnemyData())){
			if (data['active'] === 'true'){
				activeEnemyNames.push(name);
			}
		}
		return activeEnemyNames;
	}
	static getEnemyCard(key: string){
		const fullEnemyData = CardCenter.getEnemyData();
		if (fullEnemyData[key] != null){
			return EnemyCard.loadCardFromJson(key, fullEnemyData[key]);
		}
		return null;
	}

	private static concatData(o1:{}, o2:{}) : {}{
		for (const key of Object.keys(o2)){
			o1[key] = o2[key];
		}
		return o1;
	}

	static getCardData(){
		if (Object.keys(CardCenter.userCardData).length === 0){
			return CardCenter.cardData;
		}
		let fullCardData = JSON.parse(JSON.stringify(CardCenter.cardData));
		fullCardData = CardCenter.concatData(fullCardData, CardCenter.userCardData);
		return fullCardData;
	}

	static setupDefaultTeamStar(team: Team, ssrStar: number, srStar: number){
		for (const card of team.cards){
			if (card.rarity == Rarity.SSR){
				card.star = ssrStar;
			}
			else if (card.rarity == Rarity.SR){
				card.star = srStar;
			}
		}
	}

	static loadCard(name: string) : Card{
		if (CardCenter.getCardData()[name] == null){
			throw new Error('Card does not exists: ' + name);
		}
		return Card.loadCardFromJson(name, CardCenter.getCardData()[name]);
	}

	// only get basic card info
	static loadCardBasic(name: string) : Card {
		if (CardCenter.getCardData()[name] == null){
			throw new Error('Card does not exists: ' + name);
		}
		return Card.loadCardFromJson(name, CardCenter.getCardData()[name], false);
	}

	static getCardNameByChar(char: string) : string[]{
		let arr : string[] = [];
		const cardData = CardCenter.getCardData();
		for (const name of Object.keys(cardData)){
			if (cardData[name].char == char){
				arr.push(name);
			}
		}
		arr = arr.reverse();
		return arr;
	}
}

export class EnemyCard extends Card{
	active: boolean = false;
	remainHp: number;
	lowestHp: number; // For record the lowest HP interval (Eg. remain HP can higher after heal)

	hpLock: string[] = [];
	battleHpLock: string[] = [];

	shield: number = 0;
	isGuard: false;
	guardPercent: 50;

	static loadCardFromJson(name: string, data:Object) : EnemyCard {
		let card = new EnemyCard();
		card.name = name;
		card = EnemyCard.updateCard(card, data);
		return card;
	}

	updateCard(data: Object) : EnemyCard{
		return EnemyCard.updateCard(this, data);
	}

	static updateCard(card: EnemyCard, data:Object) : EnemyCard {
		const simpleRules = ['attackRule', 'skillLv1Rule', 'skillLv2Rule', 'skillLv3Rule'];
		const permRules = ['star3Rule', 'star5Rule', 'pot6Rule', 'pot12Rule'];
		for (const key of Object.keys(data)) {
			if (simpleRules.includes(key) || permRules.includes(key)){
				const isPermRule = permRules.includes(key);
				card[key] = [];
				for (const ruleItem of data[key]){
					const rule = Rule.loadRule(ruleItem, isPermRule);
					rule.parentCardName = card.name;
					card[key].push(rule);
				}
			}
			else{
				card[key] = data[key];
			}
		}
		return card;
	}

	addRemainHp(val: number){
		if (this.remainHp + val >= this.hp){
			this.remainHp = this.hp;
			this.currentHp = 1;
		}
		else{
			this.remainHp += val;
			this.currentHp = this.remainHp / this.hp;
		}
	}
	minusRemainHp(val: number){
		let nextLockHpVal = 0;
		let nextLockHpPercent = 0;

		if (this.battleHpLock.length > 0){
			nextLockHpPercent = Util.getNumber(this.battleHpLock[0]);
			nextLockHpVal = Math.floor(this.hp * nextLockHpPercent);
		}

		if (this.remainHp - val <= nextLockHpVal){
			this.remainHp = nextLockHpVal;
			this.currentHp = nextLockHpPercent;
		}
		else{
			this.remainHp -= val;
			this.currentHp = this.remainHp / this.hp;
		}

		this.lowestHp = this.remainHp;
	}
}